import asyncio
from datetime import datetime

from signal_desk.models.news import (
    CrawledArticle,
    FeedSource,
    IngestRequest,
    ParsedArticle,
    RssEntry,
    ScoreBreakdown,
    UserLlmConfig,
)
from signal_desk.pipelines.ingestion import FeedIngestionPipeline


class FakeSettings:
    crawler_user_agent = "SignalDeskTests/1.0"


class FakeRssService:
    def __init__(self, entries: list[RssEntry]) -> None:
        self._entries = entries

    async def fetch_entries(self, feed_url: str, limit: int = 25) -> list[RssEntry]:
        return self._entries[:limit]


class FakeCrawler:
    def __init__(self, failing_urls: set[str] | None = None) -> None:
        self.crawled_urls: list[str] = []
        self._failing_urls = failing_urls or set()

    async def crawl(self, entry: RssEntry) -> CrawledArticle:
        self.crawled_urls.append(str(entry.link))
        if str(entry.link) in self._failing_urls:
            raise ValueError("blocked by bot protection")

        return CrawledArticle(
            source_url=entry.source_url,
            url=entry.link,
            canonical_url=entry.link,
            title=entry.title,
            text="Article body " * 30,
            published_at=entry.published_at,
        )


class FakeParser:
    def __init__(self) -> None:
        self.parsed_urls: list[str] = []
        self.parsed_texts: list[str] = []

    async def parse(
        self,
        article: CrawledArticle,
        llm_client: object,
        preferences: object,
    ) -> ParsedArticle:
        self.parsed_urls.append(str(article.url))
        self.parsed_texts.append(article.text)
        return ParsedArticle(
            url=article.url,
            title=article.title,
            summary="A useful summary of the article for the reader.",
            category="AI",
            tags=["ai"],
            scores=ScoreBreakdown(impact=70, relevance=75),
            why_it_matters="This matters because it changes the AI news landscape.",
            what_to_watch="Watch how the story develops over the next few days.",
            llm_model="test-model",
            prompt_version="test-prompt",
            raw={"ok": True},
        )


class TrackingCrawler(FakeCrawler):
    def __init__(self, delay_seconds: float = 0.01) -> None:
        super().__init__()
        self.active = 0
        self.max_active = 0
        self._delay_seconds = delay_seconds

    async def crawl(self, entry: RssEntry) -> CrawledArticle:
        self.active += 1
        self.max_active = max(self.max_active, self.active)
        await asyncio.sleep(self._delay_seconds)
        try:
            return await super().crawl(entry)
        finally:
            self.active -= 1


class TrackingParser(FakeParser):
    def __init__(self, delay_seconds: float = 0.01) -> None:
        super().__init__()
        self.active = 0
        self.max_active = 0
        self._delay_seconds = delay_seconds

    async def parse(
        self,
        article: CrawledArticle,
        llm_client: object,
        preferences: object,
    ) -> ParsedArticle:
        self.active += 1
        self.max_active = max(self.max_active, self.active)
        await asyncio.sleep(self._delay_seconds)
        try:
            return await super().parse(article, llm_client, preferences)
        finally:
            self.active -= 1


class FakeRepository:
    def __init__(self, existing_urls: set[str] | None = None) -> None:
        self._existing_urls = existing_urls or set()
        self.saved_articles: list[str] = []

    async def upsert_feed_source(self, source: FeedSource) -> dict[str, str | None]:
        return {"id": source.id}

    async def existing_article_urls(self, user_id: str, urls: list[str]) -> set[str]:
        return self._existing_urls.intersection(urls)

    async def upsert_parsed_article(
        self,
        user_id: str,
        article: ParsedArticle,
        source_id: str | None = None,
        published_at: datetime | None = None,
    ) -> dict[str, str]:
        self.saved_articles.append(str(article.url))
        return {"url": str(article.url)}


def make_entry(
    url: str,
    title: str = "Article",
    summary: str = "",
    raw_content: str = "",
) -> RssEntry:
    return RssEntry(
        source_url="https://example.com/rss.xml",
        title=title,
        link=url,
        summary=summary,
        raw_content=raw_content,
    )


def make_request() -> IngestRequest:
    return IngestRequest(
        source=FeedSource(
            id="source-1",
            user_id="user-1",
            title="Example",
            feed_url="https://example.com/rss.xml",
        ),
        llm=UserLlmConfig(
            base_url="https://llm.example.com/v1",
            api_key="test-key",
            model="test-model",
        ),
    )


def test_ingestion_deduplicates_rss_entries_before_crawling_and_parsing() -> None:
    asyncio.run(_run_rss_duplicate_test())


async def _run_rss_duplicate_test() -> None:
    crawler = FakeCrawler()
    parser = FakeParser()
    repository = FakeRepository()
    pipeline = FeedIngestionPipeline(FakeSettings(), repository)  # type: ignore[arg-type]
    pipeline._rss = FakeRssService(
        [
            make_entry("https://example.com/story"),
            make_entry("https://example.com/story#comments"),
        ]
    )
    pipeline._crawler = crawler  # type: ignore[assignment]
    pipeline._parser = parser  # type: ignore[assignment]

    result = await pipeline.run(make_request())

    assert result.discovered == 2
    assert result.skipped_duplicates == 1
    assert result.crawled == 1
    assert result.parsed == 1
    assert crawler.crawled_urls == ["https://example.com/story"]
    assert parser.parsed_urls == ["https://example.com/story"]


def test_ingestion_skips_existing_articles_before_llm_parsing() -> None:
    asyncio.run(_run_existing_article_test())


async def _run_existing_article_test() -> None:
    crawler = FakeCrawler()
    parser = FakeParser()
    repository = FakeRepository(existing_urls={"https://example.com/known"})
    pipeline = FeedIngestionPipeline(FakeSettings(), repository)  # type: ignore[arg-type]
    pipeline._rss = FakeRssService(
        [
            make_entry("https://example.com/known"),
            make_entry("https://example.com/new"),
        ]
    )
    pipeline._crawler = crawler  # type: ignore[assignment]
    pipeline._parser = parser  # type: ignore[assignment]

    result = await pipeline.run(make_request())

    assert result.discovered == 2
    assert result.skipped_duplicates == 1
    assert result.crawled == 1
    assert result.parsed == 1
    assert repository.saved_articles == ["https://example.com/new"]


def test_ingestion_uses_rss_content_when_crawling_fails() -> None:
    asyncio.run(_run_rss_fallback_test())


async def _run_rss_fallback_test() -> None:
    url = "https://example.com/protected"
    rss_content = "RSS fallback body with enough detail for parsing. " * 8
    crawler = FakeCrawler(failing_urls={url})
    parser = FakeParser()
    repository = FakeRepository()
    pipeline = FeedIngestionPipeline(FakeSettings(), repository)  # type: ignore[arg-type]
    pipeline._rss = FakeRssService(
        [make_entry(url, summary="Short feed summary", raw_content=rss_content)]
    )
    pipeline._crawler = crawler  # type: ignore[assignment]
    pipeline._parser = parser  # type: ignore[assignment]

    result = await pipeline.run(make_request())

    assert result.discovered == 1
    assert result.crawled == 0
    assert result.parsed == 1
    assert result.failures == []
    assert parser.parsed_urls == [url]
    assert rss_content.strip() in parser.parsed_texts[0]
    assert repository.saved_articles == [url]


def test_ingestion_reports_failure_when_crawl_and_rss_fallback_fail() -> None:
    asyncio.run(_run_missing_rss_fallback_test())


async def _run_missing_rss_fallback_test() -> None:
    url = "https://example.com/protected"
    crawler = FakeCrawler(failing_urls={url})
    parser = FakeParser()
    repository = FakeRepository()
    pipeline = FeedIngestionPipeline(FakeSettings(), repository)  # type: ignore[arg-type]
    pipeline._rss = FakeRssService([make_entry(url, summary="Too short")])
    pipeline._crawler = crawler  # type: ignore[assignment]
    pipeline._parser = parser  # type: ignore[assignment]

    result = await pipeline.run(make_request())

    assert result.discovered == 1
    assert result.crawled == 0
    assert result.parsed == 0
    assert parser.parsed_urls == []
    assert len(result.failures) == 1
    assert "RSS fallback content was too short" in result.failures[0]


def test_ingestion_processes_articles_with_bounded_concurrency() -> None:
    asyncio.run(_run_bounded_concurrency_test())


async def _run_bounded_concurrency_test() -> None:
    crawler = TrackingCrawler()
    parser = TrackingParser()
    repository = FakeRepository()
    pipeline = FeedIngestionPipeline(FakeSettings(), repository)  # type: ignore[arg-type]
    pipeline._rss = FakeRssService(
        [make_entry(f"https://example.com/story-{index}") for index in range(5)]
    )
    pipeline._crawler = crawler  # type: ignore[assignment]
    pipeline._parser = parser  # type: ignore[assignment]
    request = make_request().model_copy(update={"crawl_concurrency": 2, "parse_concurrency": 1})

    result = await pipeline.run(request)

    assert result.parsed == 5
    assert crawler.max_active == 2
    assert parser.max_active == 1