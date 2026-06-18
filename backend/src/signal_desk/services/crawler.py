from typing import Any

from crawl4ai import AsyncWebCrawler, BrowserConfig, CacheMode, CrawlerRunConfig

from signal_desk.core.config import Settings
from signal_desk.models.news import CrawledArticle, RssEntry


class ArticleCrawler:
    def __init__(self, settings: Settings, timeout_seconds: float = 20.0) -> None:
        self._settings = settings
        self._timeout_seconds = timeout_seconds

    async def crawl(self, entry: RssEntry) -> CrawledArticle:
        browser_config = BrowserConfig(
            headless=True,
            user_agent=self._settings.crawler_user_agent,
            verbose=False,
        )
        run_config = CrawlerRunConfig(
            cache_mode=CacheMode.BYPASS,
            excluded_tags=["script", "style", "noscript", "svg", "iframe", "form", "nav", "footer"],
            page_timeout=int(self._timeout_seconds * 1000),
            remove_forms=True,
            remove_overlay_elements=True,
            word_count_threshold=10,
        )

        async with AsyncWebCrawler(config=browser_config) as crawler:
            result = await crawler.arun(str(entry.link), config=run_config)

        if not result.success:
            raise ValueError(result.error_message or "crawl4ai failed to crawl article")

        metadata = result.metadata or {}
        title = self._title(metadata) or entry.title
        canonical_url = self._canonical_url(metadata)
        final_url = result.redirected_url or result.url or str(entry.link)
        text = self._markdown_fit(result)

        return CrawledArticle(
            source_url=entry.source_url,
            url=final_url,
            canonical_url=canonical_url,
            title=title,
            text=text,
            excerpt=entry.summary,
            published_at=entry.published_at,
            byline=", ".join(entry.authors) if entry.authors else None,
        )

    def _title(self, metadata: dict[str, Any]) -> str | None:
        title = metadata.get("title") or metadata.get("og:title") or metadata.get("twitter:title")
        return str(title).strip() if title else None

    def _canonical_url(self, metadata: dict[str, Any]) -> str | None:
        canonical_url = metadata.get("canonical_url") or metadata.get("canonical")
        return str(canonical_url).strip() if canonical_url else None

    def _markdown_fit(self, result: Any) -> str:
        fit_markdown = getattr(result, "fit_markdown", None)
        if fit_markdown:
            return str(fit_markdown).strip()

        markdown_v2 = getattr(result, "markdown_v2", None)
        if markdown_v2 and getattr(markdown_v2, "fit_markdown", None):
            return str(markdown_v2.fit_markdown).strip()

        markdown = getattr(result, "markdown", None)
        if markdown and getattr(markdown, "fit_markdown", None):
            return str(markdown.fit_markdown).strip()
        if markdown and getattr(markdown, "raw_markdown", None):
            return str(markdown.raw_markdown).strip()
        if markdown:
            return str(markdown).strip()

        raise ValueError("crawl4ai did not return markdown content")
