import asyncio
from collections.abc import Awaitable, Callable
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, status

from signal_desk.core.config import Settings, get_settings
from signal_desk.models.news import (
    BriefingRequest,
    DailyBriefing,
    FeedSyncRequest,
    FeedSyncResult,
    HeadlineSyncResult,
    IngestRequest,
    IngestResult,
    LlmCredentialResponse,
    LlmCredentialSaveRequest,
    LlmCredentialUpdateRequest,
    UserLlmConfig,
    UserPreferences,
)
from signal_desk.pipelines.ingestion import FeedIngestionPipeline
from signal_desk.services.llm import LlmClient
from signal_desk.services.secrets import SecretStore, mask_secret
from signal_desk.services.summary import SummaryService
from signal_desk.services.supabase import NewsRepository, SupabaseService
from signal_desk.services.sync_jobs import SyncJobRepositoryError, sync_job_event

router = APIRouter()
ProgressCallback = Callable[[dict[str, object]], Awaitable[None]]
CancelChecker = Callable[[], Awaitable[bool]]


def get_news_repository(settings: Annotated[Settings, Depends(get_settings)]) -> NewsRepository:
    return NewsRepository(SupabaseService(settings))


def get_ingestion_pipeline(
    settings: Annotated[Settings, Depends(get_settings)],
    repository: Annotated[NewsRepository, Depends(get_news_repository)],
) -> FeedIngestionPipeline:
    return FeedIngestionPipeline(settings, repository)


async def run_feed_sync(
    request: FeedSyncRequest,
    settings: Settings,
    repository: NewsRepository,
    client_request: Request | None = None,
    progress: ProgressCallback | None = None,
    should_cancel: CancelChecker | None = None,
    final_units: int = 0,
) -> tuple[FeedSyncResult, UserLlmConfig, object, str, str | None]:
    try:
        secret_store = SecretStore(settings.llm_credential_encryption_key)
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="LLM credential encryption is not configured",
        ) from error

    credential = await repository.get_llm_credential(request.user_id, request.provider_label)
    if credential is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Save LLM settings before syncing feeds.",
        )

    try:
        api_key = secret_store.decrypt(credential.encrypted_api_key)
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Stored LLM credential could not be decrypted.",
        ) from error

    if request.source_id:
        source = await repository.get_feed_source(request.user_id, request.source_id)
        if source is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Selected feed source was not found.",
            )
        sources = [source]
    else:
        sources = await repository.list_enabled_feed_sources(request.user_id)
    preferences = await repository.get_user_preferences(request.user_id)
    llm = UserLlmConfig(
        base_url=credential.base_url,
        api_key=api_key,
        model=credential.model,
    )
    pipeline = FeedIngestionPipeline(settings, repository)
    results: list[IngestResult] = []
    failures: list[str] = []
    feed_units = request.limit_per_source
    feed_work_total = max(len(sources) * feed_units, len(sources), 1)
    total_work = feed_work_total + final_units
    await _publish(
        progress,
        status="running",
        phase="preparing",
        message=f"Preparing {len(sources)} {'feed' if request.source_id else 'enabled feeds'}.",
        current=0,
        total=total_work,
    )

    for source_index, source in enumerate(sources, start=1):
        if client_request is not None and await client_request.is_disconnected():
            raise HTTPException(status_code=499, detail="Sync canceled.")
        if should_cancel is not None and await should_cancel():
            raise asyncio.CancelledError

        source_label = source.title or str(source.feed_url)
        source_base = (source_index - 1) * feed_units

        async def source_progress(
            event: dict[str, object],
            base: int = source_base,
            units: int = feed_units,
            label: str = source_label,
        ) -> None:
            next_event = dict(event)
            local_current = next_event.get("current")
            if isinstance(local_current, int | float):
                next_event["current"] = base + min(int(local_current), units)
            else:
                next_event["current"] = base
            next_event["total"] = total_work
            next_event["source"] = label
            await _publish(progress, **next_event)

        await _publish(
            progress,
            status="running",
            phase="syncing_source",
            message=f"Syncing feed {source_index} of {len(sources)}: {source_label}",
            current=source_base,
            total=total_work,
            source=source_label,
        )

        try:
            results.append(
                await pipeline.run(
                    IngestRequest(
                        source=source,
                        llm=llm,
                        provider_label=credential.provider_label,
                        llm_credential_id=credential.id,
                        preferences=preferences,
                        limit=request.limit_per_source,
                    ),
                    progress=source_progress,
                    should_cancel=should_cancel,
                )
            )
        except Exception as error:  # noqa: BLE001 - sync should continue source-by-source
            failures.append(f"{source.feed_url}: {error}")
        await _publish(
            progress,
            status="running",
            phase="completed_source",
            message=f"Finished feed {source_index} of {len(sources)}: {source_label}",
            current=min(source_index * feed_units, feed_work_total),
            total=total_work,
            source=source_label,
        )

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
        credential.provider_label,
        credential.id,
    )


async def _publish(progress: ProgressCallback | None, **event: object) -> None:
    if progress is not None:
        await progress(event)


def _sync_job_request_payload(request: FeedSyncRequest) -> dict[str, object]:
    try:
        user_id = str(UUID(request.user_id))
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Sync requires a valid authenticated Supabase user id.",
        ) from error

    return {
        "user_id": user_id,
        "provider_label": request.provider_label,
        "source_id": request.source_id,
        "briefing_category": request.briefing_category,
        "briefing_focus": request.briefing_focus,
        "briefing_only": request.briefing_only,
        "limit_per_source": request.limit_per_source,
    }


async def _run_headline_briefing_step(
    job: object | None,
    request: FeedSyncRequest,
    repository: NewsRepository,
    sync_result: FeedSyncResult,
    llm: UserLlmConfig,
    preferences: UserPreferences,
    provider_label: str,
    llm_credential_id: str | None,
    progress_start: int = 0,
    progress_total: int = 1,
) -> HeadlineSyncResult:
    if job is not None and job.cancel_requested:
        raise asyncio.CancelledError

    if job is not None:
        await job.publish({
            "status": "running",
            "phase": "loading_articles",
            "message": "Loading parsed articles for the briefing.",
            "current": progress_start,
            "total": progress_total,
        })

    articles = await repository.list_recent_parsed_articles(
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
            usage_recorder=lambda usage: repository.record_llm_usage(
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
        if job is not None and job.cancel_requested:
            raise asyncio.CancelledError
        if job is not None:
            await job.publish({
                "status": "running",
                "phase": "building_briefing",
                "message": "Building impact briefing.",
                "current": min(progress_start + 1, progress_total),
                "total": progress_total,
            })
        impact_briefing = await SummaryService().build_daily_briefing(
            articles,
            make_llm_client(),
            preferences,
            request.briefing_category,
            "impact",
        )
        await repository.upsert_daily_briefing(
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
        if job is not None and job.cancel_requested:
            raise asyncio.CancelledError
        if job is not None:
            await job.publish({
                "status": "running",
                "phase": "building_briefing",
                "message": "Building relevance briefing.",
                "current": min(progress_start + 2, progress_total),
                "total": progress_total,
            })
        relevance_briefing = await SummaryService().build_daily_briefing(
            articles,
            make_llm_client(),
            preferences,
            request.briefing_category,
            "relevance",
        )
        await repository.upsert_daily_briefing(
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


@router.post("/feeds/ingest", response_model=IngestResult, tags=["feeds"])
async def ingest_feed(
    request: IngestRequest,
    pipeline: Annotated[FeedIngestionPipeline, Depends(get_ingestion_pipeline)],
) -> IngestResult:
    return await pipeline.run(request)


@router.post("/feeds/sync", response_model=FeedSyncResult, tags=["feeds"])
async def sync_feeds(
    client_request: Request,
    request: FeedSyncRequest,
    settings: Annotated[Settings, Depends(get_settings)],
    repository: Annotated[NewsRepository, Depends(get_news_repository)],
) -> FeedSyncResult:
    sync_result, _, _, _, _ = await run_feed_sync(request, settings, repository, client_request)
    return sync_result


@router.post("/feeds/sync/jobs", tags=["feeds"])
async def start_feed_sync_job(
    request: FeedSyncRequest,
    repository: Annotated[NewsRepository, Depends(get_news_repository)],
) -> dict[str, str]:
    sync_request = _sync_job_request_payload(request)
    try:
        job = await repository.create_sync_job(
            user_id=str(sync_request["user_id"]),
            mode="articles",
            request=sync_request,
        )
    except SyncJobRepositoryError as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(error),
        ) from error
    return {"jobId": job.id}


@router.post("/headlines/sync/jobs", tags=["briefings"])
async def start_headline_sync_job(
    request: FeedSyncRequest,
    repository: Annotated[NewsRepository, Depends(get_news_repository)],
) -> dict[str, str]:
    sync_request = _sync_job_request_payload(request)
    try:
        job = await repository.create_sync_job(
            user_id=str(sync_request["user_id"]),
            mode="headlines",
            request=sync_request,
        )
    except SyncJobRepositoryError as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(error),
        ) from error
    return {"jobId": job.id}


@router.get("/sync/jobs/active", tags=["sync"])
async def get_active_sync_job(
    user_id: str,
    repository: Annotated[NewsRepository, Depends(get_news_repository)],
):
    try:
        job = await repository.get_active_sync_job_for_user(user_id)
    except SyncJobRepositoryError as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(error),
        ) from error
    if job is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No active sync job found.",
        )

    return sync_job_event(job)


@router.get("/sync/jobs/{job_id}", tags=["sync"])
async def get_sync_job(
    job_id: str,
    repository: Annotated[NewsRepository, Depends(get_news_repository)],
):
    try:
        job = await repository.get_sync_job(job_id)
    except SyncJobRepositoryError as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(error),
        ) from error
    if job is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sync job not found.")

    return sync_job_event(job)


@router.post("/sync/jobs/{job_id}/cancel", tags=["sync"])
async def cancel_sync_job(
    job_id: str,
    repository: Annotated[NewsRepository, Depends(get_news_repository)],
) -> dict[str, str]:
    try:
        canceled = await repository.cancel_sync_job(job_id)
    except SyncJobRepositoryError as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(error),
        ) from error
    if not canceled:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sync job not found.")

    return {"jobId": job_id, "status": "canceling"}


@router.post("/headlines/sync", response_model=HeadlineSyncResult, tags=["briefings"])
async def sync_headlines(
    client_request: Request,
    request: FeedSyncRequest,
    settings: Annotated[Settings, Depends(get_settings)],
    repository: Annotated[NewsRepository, Depends(get_news_repository)],
) -> HeadlineSyncResult:
    if request.briefing_only:
        try:
            secret_store = SecretStore(settings.llm_credential_encryption_key)
        except ValueError as error:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="LLM credential encryption is not configured",
            ) from error

        credential = await repository.get_llm_credential(request.user_id, request.provider_label)
        if credential is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Save LLM settings before syncing feeds.",
            )

        try:
            api_key = secret_store.decrypt(credential.encrypted_api_key)
        except ValueError as error:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Stored LLM credential could not be decrypted.",
            ) from error

        sync_result = FeedSyncResult(user_id=request.user_id, source_count=0)
        llm = UserLlmConfig(base_url=credential.base_url, api_key=api_key, model=credential.model)
        preferences = await repository.get_user_preferences(request.user_id)
        provider_label = credential.provider_label
        llm_credential_id = credential.id
    else:
        sync_result, llm, preferences, provider_label, llm_credential_id = await run_feed_sync(
            request,
            settings,
            repository,
            client_request,
        )

    if await client_request.is_disconnected():
        raise HTTPException(status_code=499, detail="Sync canceled.")

    return await _run_headline_briefing_step(
        None,
        request,
        repository,
        sync_result,
        llm,
        preferences,
        provider_label,
        llm_credential_id,
    )


@router.post("/briefings/daily", response_model=DailyBriefing, tags=["briefings"])
async def build_daily_briefing(
    request: BriefingRequest,
    repository: Annotated[NewsRepository, Depends(get_news_repository)],
) -> DailyBriefing:
    llm_client = LlmClient(
        request.llm,
        usage_recorder=lambda usage: repository.record_llm_usage(
            user_id=request.user_id,
            llm_credential_id=None,
            provider_label="Custom provider",
            base_url=str(request.llm.base_url),
            model=request.llm.model,
            usage=usage,
        ),
    )
    briefing = await SummaryService().build_daily_briefing(
        request.articles,
        llm_client,
        request.preferences,
        briefing_focus=request.briefing_focus,
    )
    await repository.upsert_daily_briefing(request.user_id, briefing)
    return briefing


@router.post(
    "/llm/credentials",
    response_model=LlmCredentialResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["llm"],
)
async def save_llm_credentials(
    request: LlmCredentialSaveRequest,
    settings: Annotated[Settings, Depends(get_settings)],
    repository: Annotated[NewsRepository, Depends(get_news_repository)],
) -> LlmCredentialResponse:
    try:
        secret_store = SecretStore(settings.llm_credential_encryption_key)
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="LLM credential encryption is not configured",
        ) from error

    encrypted_key = secret_store.encrypt(request.llm.api_key)
    return await repository.upsert_llm_credential(
        user_id=request.user_id,
        provider_label=request.provider_label,
        base_url=str(request.llm.base_url),
        model=request.llm.model,
        encrypted_api_key=encrypted_key,
        masked_api_key=mask_secret(request.llm.api_key),
        input_token_cost_per_million=request.input_token_cost_per_million,
        output_token_cost_per_million=request.output_token_cost_per_million,
    )


@router.put(
    "/llm/credentials/{credential_id}",
    response_model=LlmCredentialResponse,
    tags=["llm"],
)
async def update_llm_credentials(
    credential_id: str,
    request: LlmCredentialUpdateRequest,
    settings: Annotated[Settings, Depends(get_settings)],
    repository: Annotated[NewsRepository, Depends(get_news_repository)],
) -> LlmCredentialResponse:
    encrypted_key = None
    masked_key = None
    if request.api_key and request.api_key.strip():
        try:
            secret_store = SecretStore(settings.llm_credential_encryption_key)
        except ValueError as error:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="LLM credential encryption is not configured",
            ) from error

        encrypted_key = secret_store.encrypt(request.api_key)
        masked_key = mask_secret(request.api_key)

    updated = await repository.update_llm_credential(
        credential_id=credential_id,
        user_id=request.user_id,
        provider_label=request.provider_label,
        base_url=str(request.base_url),
        model=request.model,
        encrypted_api_key=encrypted_key,
        masked_api_key=masked_key,
        input_token_cost_per_million=request.input_token_cost_per_million,
        output_token_cost_per_million=request.output_token_cost_per_million,
    )
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="LLM credential not found.",
        )

    return updated


@router.delete("/llm/credentials/{credential_id}", tags=["llm"])
async def delete_llm_credentials(
    credential_id: str,
    user_id: str,
    repository: Annotated[NewsRepository, Depends(get_news_repository)],
) -> dict[str, str]:
    deleted = await repository.delete_llm_credential(credential_id, user_id)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="LLM credential not found.",
        )

    return {"id": credential_id, "status": "deleted"}
