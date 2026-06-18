import asyncio
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from urllib.parse import urlsplit, urlunsplit

from signal_desk.core.config import Settings
from signal_desk.models.news import (
    CrawledArticle,
    IngestRequest,
    IngestResult,
    ParsedArticle,
    RssEntry,
)
from signal_desk.services.crawler import ArticleCrawler
from signal_desk.services.llm import LlmClient
from signal_desk.services.parser import ArticleParser
from signal_desk.services.rss import RssService
from signal_desk.services.supabase import NewsRepository

ProgressCallback = Callable[[dict[str, object]], Awaitable[None]]
CancelChecker = Callable[[], Awaitable[bool]]


@dataclass
class _IngestionCounters:
    crawled: int = 0
    parsed: int = 0
    persisted: int = 0
    skipped_duplicates: int = 0
    completed_units: int = 0
    parsed_articles: list[ParsedArticle] = field(default_factory=list)
    failures: list[str] = field(default_factory=list)


class FeedIngestionPipeline:
    def __init__(
        self,
        settings: Settings,
        repository: NewsRepository | None = None,
        crawl_semaphore: asyncio.Semaphore | None = None,
        parse_semaphore: asyncio.Semaphore | None = None,
    ) -> None:
        self._rss = RssService()
        self._crawler = ArticleCrawler(settings)
        self._parser = ArticleParser()
        self._repository = repository
        self._crawl_semaphore = crawl_semaphore
        self._parse_semaphore = parse_semaphore

    async def run(
        self,
        request: IngestRequest,
        progress: ProgressCallback | None = None,
        should_cancel: CancelChecker | None = None,
    ) -> IngestResult:
        saved_source = None
        if self._repository:
            saved_source = await self._repository.upsert_feed_source(request.source)

        await self._publish(
            progress,
            phase="fetching_feed",
            message=f"Fetching {request.source.title or request.source.feed_url}",
        )
        entries = await self._rss.fetch_entries(str(request.source.feed_url), limit=request.limit)
        llm_client = LlmClient(
            request.llm,
            usage_recorder=self._usage_recorder(request),
        )
        skipped_duplicates = 0
        entries_to_crawl = await self._entries_not_already_processed(
            request.source.user_id,
            entries,
        )
        skipped_duplicates += len(entries) - len(entries_to_crawl)
        seen_processed_urls: set[str] = set()
        seen_processed_urls_lock = asyncio.Lock()
        counters = _IngestionCounters(skipped_duplicates=skipped_duplicates)
        counters_lock = asyncio.Lock()
        crawl_semaphore = self._crawl_semaphore or asyncio.Semaphore(request.crawl_concurrency)
        parse_semaphore = self._parse_semaphore or asyncio.Semaphore(request.parse_concurrency)
        total_units = max(len(entries_to_crawl) * 2, 1)
        await self._publish(
            progress,
            phase="deduped_feed",
            message=f"Found {len(entries_to_crawl)} new candidate articles",
            current=0,
            total=total_units,
        )

        async def advance_progress(
            *,
            phase: str,
            message: str,
            units: int = 1,
        ) -> None:
            async with counters_lock:
                counters.completed_units += units
                current = min(counters.completed_units, total_units)

            await self._publish(
                progress,
                phase=phase,
                message=message,
                current=current,
                total=total_units,
            )

        async def process_entry(index: int, entry: RssEntry) -> None:
            completed_article_units = 0
            if should_cancel is not None and await should_cancel():
                raise asyncio.CancelledError

            try:
                await self._publish(
                    progress,
                    phase="crawling_article",
                    message=f"Crawling article {index} of {len(entries_to_crawl)}",
                    current=counters.completed_units,
                    total=total_units,
                )
                try:
                    async with crawl_semaphore:
                        article = await self._crawler.crawl(entry)
                    async with counters_lock:
                        counters.crawled += 1
                except Exception as crawl_error:  # noqa: BLE001 - fallback is intentionally broad
                    article = self._article_from_rss_entry(entry, crawl_error)
                    await self._publish(
                        progress,
                        phase="rss_fallback",
                        message=f"Using RSS content for article {index} of {len(entries_to_crawl)}",
                        current=counters.completed_units,
                        total=total_units,
                    )
                await advance_progress(
                    phase="article_crawled",
                    message=f"Crawled article {index} of {len(entries_to_crawl)}",
                )
                completed_article_units += 1

                if await self._already_processed_after_crawl(request.source.user_id, article):
                    async with seen_processed_urls_lock:
                        seen_processed_urls.add(
                            self._dedupe_key(article.canonical_url or article.url)
                        )
                    async with counters_lock:
                        counters.skipped_duplicates += 1
                    await advance_progress(
                        phase="skipped_duplicate",
                        message=f"Skipped duplicate article {index} of {len(entries_to_crawl)}",
                    )
                    completed_article_units += 1
                    return

                article_key = self._dedupe_key(article.canonical_url or article.url)
                async with seen_processed_urls_lock:
                    if article_key in seen_processed_urls:
                        should_skip = True
                    else:
                        seen_processed_urls.add(article_key)
                        should_skip = False

                if should_skip:
                    async with counters_lock:
                        counters.skipped_duplicates += 1
                    await advance_progress(
                        phase="skipped_duplicate",
                        message=f"Skipped duplicate article {index} of {len(entries_to_crawl)}",
                    )
                    completed_article_units += 1
                    return

                await self._publish(
                    progress,
                    phase="parsing_article",
                    message=f"Parsing article {index} of {len(entries_to_crawl)}",
                    current=counters.completed_units,
                    total=total_units,
                )
                async with parse_semaphore:
                    parsed_article = await self._parser.parse(
                        article,
                        llm_client,
                        request.preferences,
                    )
                async with counters_lock:
                    counters.parsed += 1
                    counters.parsed_articles.append(parsed_article)
                if self._repository:
                    await self._repository.upsert_parsed_article(
                        request.source.user_id,
                        parsed_article,
                        source_id=saved_source.get("id") if saved_source else request.source.id,
                        published_at=entry.published_at,
                    )
                    async with counters_lock:
                        counters.persisted += 1
                await advance_progress(
                    phase="saved_article",
                    message=f"Saved article {index} of {len(entries_to_crawl)}",
                )
                completed_article_units += 1
            except Exception as error:  # noqa: BLE001 - pipeline needs per-entry isolation
                async with counters_lock:
                    counters.failures.append(f"{entry.link}: {error}")
                    remaining_units = max(2 - completed_article_units, 0)
                if remaining_units == 0:
                    return
                await advance_progress(
                    phase="failed_article",
                    message=f"Failed article {index} of {len(entries_to_crawl)}",
                    units=remaining_units,
                )
                await asyncio.sleep(0)

        await asyncio.gather(
            *(process_entry(index, entry) for index, entry in enumerate(entries_to_crawl, start=1))
        )

        return IngestResult(
            source_url=request.source.feed_url,
            discovered=len(entries),
            skipped_duplicates=counters.skipped_duplicates,
            crawled=counters.crawled,
            parsed=counters.parsed,
            persisted=counters.persisted,
            failures=counters.failures,
            articles=counters.parsed_articles,
        )

    async def _publish(
        self,
        progress: ProgressCallback | None,
        **event: object,
    ) -> None:
        if progress is not None:
            await progress(event)

    def _usage_recorder(self, request: IngestRequest):
        if not self._repository or not hasattr(self._repository, "record_llm_usage"):
            return None

        async def record(usage: dict[str, object]) -> None:
            await self._repository.record_llm_usage(
                user_id=request.source.user_id,
                llm_credential_id=request.llm_credential_id,
                provider_label=request.provider_label,
                base_url=str(request.llm.base_url),
                model=request.llm.model,
                usage=usage,
            )

        return record

    async def _entries_not_already_processed(
        self,
        user_id: str,
        entries: list[RssEntry],
    ) -> list[RssEntry]:
        entries_by_key: dict[str, RssEntry] = {}

        for entry in entries:
            entries_by_key.setdefault(self._dedupe_key(entry.link), entry)

        if not self._repository:
            return list(entries_by_key.values())

        candidate_urls = [str(entry.link) for entry in entries_by_key.values()]
        existing_urls = await self._repository.existing_article_urls(user_id, candidate_urls)
        existing_keys = {self._dedupe_key(url) for url in existing_urls}

        return [
            entry for key, entry in entries_by_key.items() if key not in existing_keys
        ]

    async def _already_processed_after_crawl(self, user_id: str, article: CrawledArticle) -> bool:
        if not self._repository:
            return False

        candidate_urls = [str(article.url)]
        if article.canonical_url:
            candidate_urls.append(str(article.canonical_url))

        existing_urls = await self._repository.existing_article_urls(user_id, candidate_urls)
        existing_keys = {self._dedupe_key(url) for url in existing_urls}
        return self._dedupe_key(article.canonical_url or article.url) in existing_keys

    def _article_from_rss_entry(self, entry: RssEntry, crawl_error: Exception) -> CrawledArticle:
        text_parts = [entry.raw_content, entry.summary]
        text = "\n\n".join(
            part.strip()
            for index, part in enumerate(text_parts)
            if part.strip() and part.strip() not in text_parts[:index]
        )
        if not text:
            raise ValueError(
                f"crawl failed and RSS entry had no fallback content: {crawl_error}"
            ) from crawl_error

        try:
            return CrawledArticle(
                source_url=entry.source_url,
                url=entry.link,
                title=entry.title,
                text=text,
                excerpt=entry.summary,
                published_at=entry.published_at,
                byline=", ".join(entry.authors) if entry.authors else None,
            )
        except ValueError as fallback_error:
            raise ValueError(
                "crawl failed and RSS fallback content was too short to parse reliably: "
                f"{crawl_error}"
            ) from fallback_error

    def _dedupe_key(self, url: object) -> str:
        parsed_url = urlsplit(str(url))
        path = parsed_url.path.rstrip("/") or "/"
        hostname = parsed_url.hostname.lower() if parsed_url.hostname else parsed_url.netloc.lower()
        netloc = hostname

        if parsed_url.port:
            is_default_http = parsed_url.scheme == "http" and parsed_url.port == 80
            is_default_https = parsed_url.scheme == "https" and parsed_url.port == 443
            if not is_default_http and not is_default_https:
                netloc = f"{hostname}:{parsed_url.port}"

        return urlunsplit((parsed_url.scheme.lower(), netloc, path, parsed_url.query, ""))
