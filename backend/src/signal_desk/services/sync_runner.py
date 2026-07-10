import asyncio
import logging
from collections.abc import Awaitable, Callable

from signal_desk.core.config import Settings
from signal_desk.models.news import (
    DailyBriefing,
    FeedSyncRequest,
    FeedSyncResult,
    HeadlineSyncResult,
    IngestRequest,
    IngestResult,
    UserLlmConfig,
    UserPreferences,
)
from signal_desk.pipelines.ingestion import FeedIngestionPipeline
from signal_desk.services.llm import LlmClient
from signal_desk.services.secrets import SecretStore
from signal_desk.services.summary import SummaryService
from signal_desk.services.supabase import NewsRepository
from signal_desk.services.sync_jobs import SyncJobRecord

ProgressCallback = Callable[[dict[str, object]], Awaitable[None]]
CancelChecker = Callable[[], Awaitable[bool]]
logger = logging.getLogger(__name__)


class SyncJobRunner:
    def __init__(self, settings: Settings, repository: NewsRepository) -> None:
        self._settings = settings
        self._repository = repository

    @staticmethod
    def _compute_feed_work_total(source_count: int, limit_per_source: int) -> int:
        units = limit_per_source * 2  # crawl + parse phases per article
        return max(source_count * units, source_count, 1)

    async def run(self, job: SyncJobRecord) -> None:
        request = FeedSyncRequest.model_validate(job.request)
        logger.info("Starting sync job %s mode=%s user_id=%s", job.id, job.mode, job.user_id)

        try:
            await self._repository.update_sync_job_progress(
                job.id,
                {
                    "status": "running",
                    "phase": "starting",
                    "message": "Starting sync.",
                    "current": 0,
                    "total": 1,
                },
            )
            if job.mode == "headlines" and request.briefing_only:
                llm, preferences, provider_label, llm_credential_id = (
                    await self._load_llm_context(request)
                )
                sync_result = FeedSyncResult(user_id=request.user_id, source_count=0)
            else:
                sync_result, llm, preferences, provider_label, llm_credential_id = (
                    await self.run_feed_sync(
                        request,
                        progress=lambda event: self._repository.update_sync_job_progress(
                            job.id,
                            event,
                        ),
                        should_cancel=lambda: self._repository.is_sync_job_cancel_requested(job.id),
                        final_units=2 if job.mode == "headlines" else 0,
                    )
                )

            result: FeedSyncResult | HeadlineSyncResult = sync_result
            feed_work_total = self._compute_feed_work_total(
                sync_result.source_count, request.limit_per_source
            )
            if job.mode == "headlines" and request.briefing_only:
                feed_work_total = 0
            total_work = feed_work_total + (2 if job.mode == "headlines" else 0)
            if job.mode == "headlines":
                result = await self._run_headline_briefing_step(
                    request,
                    sync_result,
                    llm,
                    preferences,
                    provider_label,
                    llm_credential_id,
                    progress=lambda event: self._repository.update_sync_job_progress(job.id, event),
                    should_cancel=lambda: self._repository.is_sync_job_cancel_requested(job.id),
                    progress_start=feed_work_total,
                    progress_total=total_work,
                )

            await self._repository.finish_sync_job(
                job.id,
                {
                    "status": "completed",
                    "phase": "completed",
                    "message": "Sync complete.",
                    "current": total_work,
                    "total": total_work,
                    "result": result.model_dump(mode="json"),
                },
            )
            logger.info("Completed sync job %s mode=%s", job.id, job.mode)
        except asyncio.CancelledError:
            await self._repository.finish_sync_job(
                job.id,
                {
                    "status": "canceled",
                    "phase": "canceled",
                    "message": "Sync canceled.",
                },
            )
            logger.info("Canceled sync job %s mode=%s", job.id, job.mode)
        except Exception as error:  # noqa: BLE001 - async job errors should surface to status
            await self._repository.finish_sync_job(
                job.id,
                {
                    "status": "failed",
                    "phase": "failed",
                    "message": str(error) or "Sync failed.",
                    "error": str(error) or "Sync failed.",
                },
            )
            logger.exception("Failed sync job %s mode=%s", job.id, job.mode)

    async def run_feed_sync(
        self,
        request: FeedSyncRequest,
        progress: ProgressCallback | None = None,
        should_cancel: CancelChecker | None = None,
        final_units: int = 0,
    ) -> tuple[FeedSyncResult, UserLlmConfig, UserPreferences, str, str | None]:
        llm, preferences, provider_label, llm_credential_id = await self._load_llm_context(request)
        credential = await self._repository.get_llm_credential(
            request.user_id,
            request.provider_label,
        )
        if credential is None:
            raise RuntimeError("Save LLM settings before syncing feeds.")

        if request.source_id:
            source = await self._repository.get_feed_source(request.user_id, request.source_id)
            if source is None:
                raise RuntimeError("Selected feed source was not found.")
            sources = [source]
        else:
            sources = await self._repository.list_enabled_feed_sources(request.user_id)
        crawl_semaphore = asyncio.Semaphore(self._settings.article_crawl_concurrency)
        parse_semaphore = asyncio.Semaphore(self._settings.article_parse_concurrency)
        source_semaphore = asyncio.Semaphore(self._settings.feed_sync_concurrency)
        pipeline = FeedIngestionPipeline(
            self._settings,
            self._repository,
            crawl_semaphore=crawl_semaphore,
            parse_semaphore=parse_semaphore,
        )
        results_by_source: list[IngestResult | None] = [None] * len(sources)
        failures: list[str] = []
        feed_units = request.limit_per_source * 2
        feed_work_total = self._compute_feed_work_total(
            len(sources), request.limit_per_source
        )
        total_work = feed_work_total + final_units
        completed_feed_work = 0
        progress_lock = asyncio.Lock()
        result_lock = asyncio.Lock()
        await self._publish(
            progress,
            status="running",
            phase="preparing",
            message=f"Preparing {len(sources)} {'feed' if request.source_id else 'enabled feeds'}.",
            current=0,
            total=total_work,
        )

        async def process_source(source_index: int, source) -> None:
            nonlocal completed_feed_work

            if should_cancel is not None and await should_cancel():
                raise asyncio.CancelledError

            source_label = source.title or str(source.feed_url)
            completed_source_work = 0

            async def source_progress(
                event: dict[str, object],
                label: str = source_label,
                units: int = feed_units,
            ) -> None:
                nonlocal completed_feed_work, completed_source_work

                next_event = dict(event)
                local_current = next_event.get("current")
                if isinstance(local_current, int | float):
                    bounded_current = min(int(local_current), units)
                else:
                    bounded_current = completed_source_work

                async with progress_lock:
                    delta = max(bounded_current - completed_source_work, 0)
                    completed_source_work = max(completed_source_work, bounded_current)
                    completed_feed_work = min(completed_feed_work + delta, feed_work_total)
                    next_event["current"] = completed_feed_work
                    next_event["total"] = total_work
                    next_event["source"] = label

                await self._publish(progress, **next_event)

            async with source_semaphore:
                await self._publish(
                    progress,
                    status="running",
                    phase="syncing_source",
                    message=f"Syncing feed {source_index} of {len(sources)}: {source_label}",
                    current=completed_feed_work,
                    total=total_work,
                    source=source_label,
                )

                try:
                    result = await pipeline.run(
                        IngestRequest(
                            source=source,
                            llm=llm,
                            provider_label=provider_label,
                            llm_credential_id=llm_credential_id,
                            preferences=preferences,
                            limit=request.limit_per_source,
                            crawl_concurrency=self._settings.article_crawl_concurrency,
                            parse_concurrency=self._settings.article_parse_concurrency,
                        ),
                        progress=source_progress,
                        should_cancel=should_cancel,
                    )
                    async with result_lock:
                        results_by_source[source_index - 1] = result
                except Exception as error:  # noqa: BLE001 - sync should continue source-by-source
                    async with result_lock:
                        failures.append(f"{source.feed_url}: {error}")

                async with progress_lock:
                    remaining_source_work = max(feed_units - completed_source_work, 0)
                    completed_source_work = feed_units
                    completed_feed_work = min(
                        completed_feed_work + remaining_source_work,
                        feed_work_total,
                    )
                    current = completed_feed_work

                await self._publish(
                    progress,
                    status="running",
                    phase="completed_source",
                    message=f"Finished feed {source_index} of {len(sources)}: {source_label}",
                    current=current,
                    total=total_work,
                    source=source_label,
                )

        await asyncio.gather(
            *(
                process_source(source_index, source)
                for source_index, source in enumerate(sources, 1)
            )
        )

        results = [result for result in results_by_source if result is not None]

        return (
            FeedSyncResult(
                user_id=request.user_id,
                source_count=len(sources),
                discovered=sum(result.discovered for result in results),
                skipped_duplicates=sum(result.skipped_duplicates for result in results),
                crawled=sum(result.crawled for result in results),
                parsed=sum(result.parsed for result in results),
                persisted=sum(result.persisted for result in results),
                failures=[failure for result in results for failure in result.failures] + failures,
                sources=results,
            ),
            llm,
            preferences,
            provider_label,
            llm_credential_id,
        )

    async def _load_llm_context(
        self,
        request: FeedSyncRequest,
    ) -> tuple[UserLlmConfig, UserPreferences, str, str | None]:
        try:
            secret_store = SecretStore(self._settings.llm_credential_encryption_key)
        except ValueError as error:
            raise RuntimeError("LLM credential encryption is not configured") from error

        credential = await self._repository.get_llm_credential(
            request.user_id,
            request.provider_label,
        )
        if credential is None:
            raise RuntimeError("Save LLM settings before syncing feeds.")

        try:
            api_key = secret_store.decrypt(credential.encrypted_api_key)
        except ValueError as error:
            raise RuntimeError("Stored LLM credential could not be decrypted.") from error

        preferences = await self._repository.get_user_preferences(request.user_id)
        return (
            UserLlmConfig(
                base_url=credential.base_url,
                api_key=api_key,
                model=credential.model,
            ),
            preferences,
            credential.provider_label,
            credential.id,
        )

    async def _run_headline_briefing_step(
        self,
        request: FeedSyncRequest,
        sync_result: FeedSyncResult,
        llm: UserLlmConfig,
        preferences: UserPreferences,
        provider_label: str,
        llm_credential_id: str | None,
        progress: ProgressCallback | None = None,
        should_cancel: CancelChecker | None = None,
        progress_start: int = 0,
        progress_total: int = 1,
    ) -> HeadlineSyncResult:
        if should_cancel is not None and await should_cancel():
            raise asyncio.CancelledError

        await self._publish(
            progress,
            status="running",
            phase="loading_articles",
            message="Loading parsed articles for the briefing.",
            current=progress_start,
            total=progress_total,
        )

        articles = await self._repository.list_recent_parsed_articles(
            request.user_id,
            category=request.briefing_category,
        )

        if not articles:
            return HeadlineSyncResult(
                user_id=request.user_id,
                feed_sync=sync_result,
                failures=[*sync_result.failures, "No parsed articles available for briefing."],
            )

        impact_briefing: DailyBriefing | None = None
        relevance_briefing: DailyBriefing | None = None
        failures: list[str] = list(sync_result.failures)

        def make_llm_client() -> LlmClient:
            return LlmClient(
                llm,
                usage_recorder=lambda usage: self._repository.record_llm_usage(
                    user_id=request.user_id,
                    llm_credential_id=llm_credential_id,
                    provider_label=provider_label,
                    base_url=str(llm.base_url),
                    model=llm.model,
                    usage=usage,
                ),
            )

        # Generate impact briefing
        try:
            if should_cancel is not None and await should_cancel():
                raise asyncio.CancelledError
            await self._publish(
                progress,
                status="running",
                phase="building_briefing",
                message="Building impact briefing.",
                current=min(progress_start + 1, progress_total),
                total=progress_total,
            )
            impact_briefing = await SummaryService().build_daily_briefing(
                articles,
                make_llm_client(),
                preferences,
                request.briefing_category,
                "impact",
            )
            await self._repository.upsert_daily_briefing(
                request.user_id,
                impact_briefing,
                request.briefing_category,
            )
        except asyncio.CancelledError:
            raise
        except Exception as error:  # noqa: BLE001
            failures.append(f"Impact briefing: {error}")

        # Generate relevance briefing
        try:
            if should_cancel is not None and await should_cancel():
                raise asyncio.CancelledError
            await self._publish(
                progress,
                status="running",
                phase="building_briefing",
                message="Building relevance briefing.",
                current=min(progress_start + 2, progress_total),
                total=progress_total,
            )
            relevance_briefing = await SummaryService().build_daily_briefing(
                articles,
                make_llm_client(),
                preferences,
                request.briefing_category,
                "relevance",
            )
            await self._repository.upsert_daily_briefing(
                request.user_id,
                relevance_briefing,
                request.briefing_category,
            )
        except asyncio.CancelledError:
            raise
        except Exception as error:  # noqa: BLE001
            failures.append(f"Relevance briefing: {error}")

        return HeadlineSyncResult(
            user_id=request.user_id,
            feed_sync=sync_result,
            briefing=impact_briefing,
            failures=failures,
        )

    async def _publish(
        self,
        progress: ProgressCallback | None,
        **event: object,
    ) -> None:
        if progress is not None:
            await progress(event)
