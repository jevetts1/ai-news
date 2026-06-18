from datetime import datetime
from email.utils import parsedate_to_datetime
from typing import Any

import feedparser
import httpx
from bs4 import BeautifulSoup

from signal_desk.models.news import RssEntry


class RssService:
    def __init__(self, timeout_seconds: float = 15.0) -> None:
        self._timeout_seconds = timeout_seconds

    async def fetch_entries(self, feed_url: str, limit: int = 25) -> list[RssEntry]:
        async with httpx.AsyncClient(
            timeout=self._timeout_seconds,
            follow_redirects=True,
        ) as client:
            response = await client.get(feed_url)
            response.raise_for_status()

        parsed_feed = feedparser.parse(response.text)
        entries: list[RssEntry] = []

        for entry in parsed_feed.entries[:limit]:
            title = getattr(entry, "title", "Untitled").strip() or "Untitled"
            link = getattr(entry, "link", "").strip()
            if not link:
                continue

            summary = self._plain_text(getattr(entry, "summary", ""))

            entries.append(
                RssEntry(
                    source_url=feed_url,
                    title=title,
                    link=link,
                    guid=getattr(entry, "id", None) or getattr(entry, "guid", None),
                    published_at=self._parse_date(getattr(entry, "published", None)),
                    summary=summary,
                    raw_content=self._entry_content(entry, summary),
                    authors=self._authors(entry),
                )
            )

        return entries

    def _parse_date(self, value: str | None) -> datetime | None:
        if not value:
            return None
        try:
            return parsedate_to_datetime(value)
        except (TypeError, ValueError):
            return None

    def _authors(self, entry: object) -> list[str]:
        authors = getattr(entry, "authors", None)
        if isinstance(authors, list):
            return [author.get("name", "") for author in authors if author.get("name")]
        author = getattr(entry, "author", None)
        return [author] if author else []

    def _entry_content(self, entry: object, summary: str) -> str:
        values: list[str] = []
        content_blocks = getattr(entry, "content", None)
        if isinstance(content_blocks, list):
            for block in content_blocks:
                value = self._mapping_value(block, "value")
                if value:
                    values.append(value)

        encoded_content = self._mapping_value(entry, "content:encoded")
        if encoded_content:
            values.append(encoded_content)

        description = self._mapping_value(entry, "description")
        if description:
            values.append(description)

        if summary:
            values.append(summary)

        cleaned_values = []
        seen_values: set[str] = set()
        for value in values:
            cleaned = self._plain_text(value)
            if cleaned and cleaned not in seen_values:
                cleaned_values.append(cleaned)
                seen_values.add(cleaned)

        return "\n\n".join(cleaned_values)

    def _mapping_value(self, value: object, key: str) -> str:
        if isinstance(value, dict):
            raw_value = value.get(key, "")
        elif hasattr(value, "get"):
            raw_value = value.get(key, "")  # type: ignore[attr-defined]
        else:
            raw_value = getattr(value, key, "")
        return str(raw_value).strip() if raw_value else ""

    def _plain_text(self, value: Any) -> str:
        if not value:
            return ""
        return BeautifulSoup(str(value), "html.parser").get_text(" ", strip=True)
