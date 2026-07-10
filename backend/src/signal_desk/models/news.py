from datetime import datetime
from enum import StrEnum
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, field_validator


class ArticleStatus(StrEnum):
    discovered = "discovered"
    crawled = "crawled"
    parsed = "parsed"
    failed = "failed"


class ScoreBreakdown(BaseModel):
    model_config = ConfigDict(extra="forbid")

    impact: int = Field(ge=0, le=100)
    relevance: int = Field(ge=0, le=100)


class ScoreComponent(BaseModel):
    model_config = ConfigDict(extra="forbid")

    score: float = Field(ge=0)
    reasoning: str = Field(min_length=20)


class ThemeAlignmentScore(ScoreComponent):
    theme: str = Field(min_length=1)


class ImpactScoreInputs(BaseModel):
    model_config = ConfigDict(extra="forbid")

    scale: ScoreComponent
    severity: ScoreComponent
    ripple: ScoreComponent
    staying_power: ScoreComponent
    surprise: ScoreComponent
    confidence: ScoreComponent
    urgency: ScoreComponent


class RelevanceScoreInputs(BaseModel):
    model_config = ConfigDict(extra="forbid")

    theme_alignments: list[ThemeAlignmentScore] = Field(default_factory=list)
    user_summary_alignment: ScoreComponent


class ScoreInputs(BaseModel):
    model_config = ConfigDict(extra="forbid")

    impact: ImpactScoreInputs
    relevance: RelevanceScoreInputs


class ScoreReasoning(BaseModel):
    model_config = ConfigDict(extra="forbid")

    impact: str = Field(default="", min_length=20)
    relevance: str = Field(default="", min_length=20)


class UserPreferences(BaseModel):
    categories: list[str] = Field(default_factory=list)
    relevance_notes: str = ""


class UserLlmConfig(BaseModel):
    base_url: HttpUrl
    api_key: str = Field(min_length=1)
    model: str = Field(min_length=1)


class LlmCredentialSaveRequest(BaseModel):
    user_id: str
    provider_label: str = "Custom provider"
    llm: UserLlmConfig
    input_token_cost_per_million: float | None = Field(default=None, ge=0)
    output_token_cost_per_million: float | None = Field(default=None, ge=0)


class LlmCredentialUpdateRequest(BaseModel):
    user_id: str
    provider_label: str = "Custom provider"
    base_url: HttpUrl
    model: str = Field(min_length=1)
    api_key: str | None = None
    input_token_cost_per_million: float | None = Field(default=None, ge=0)
    output_token_cost_per_million: float | None = Field(default=None, ge=0)


class LlmCredentialResponse(BaseModel):
    id: str | None = None
    user_id: str
    provider_label: str
    base_url: HttpUrl
    model: str
    masked_api_key: str
    input_token_cost_per_million: float | None = None
    output_token_cost_per_million: float | None = None
    is_active: bool = False


class StoredLlmCredential(BaseModel):
    id: str | None = None
    user_id: str
    provider_label: str
    base_url: HttpUrl
    model: str
    encrypted_api_key: str
    input_token_cost_per_million: float | None = None
    output_token_cost_per_million: float | None = None
    is_active: bool = False


class FeedSource(BaseModel):
    id: str | None = None
    user_id: str
    title: str | None = None
    feed_url: HttpUrl
    category_hint: str | None = None
    enabled: bool = True


class RssEntry(BaseModel):
    source_url: HttpUrl
    title: str
    link: HttpUrl
    guid: str | None = None
    published_at: datetime | None = None
    summary: str = ""
    raw_content: str = ""
    authors: list[str] = Field(default_factory=list)


class CrawledArticle(BaseModel):
    source_url: HttpUrl
    url: HttpUrl
    canonical_url: HttpUrl | None = None
    title: str
    text: str
    excerpt: str = ""
    published_at: datetime | None = None
    byline: str | None = None
    status: ArticleStatus = ArticleStatus.crawled

    @field_validator("text")
    @classmethod
    def require_meaningful_text(cls, value: str) -> str:
        if len(value.strip()) < 200:
            raise ValueError("article text is too short to parse reliably")
        return value


class ParsedArticle(BaseModel):
    url: HttpUrl
    title: str
    summary: str
    category: str
    tags: list[str] = Field(default_factory=list)
    score_reasoning: ScoreReasoning = Field(default_factory=ScoreReasoning)
    scores: ScoreBreakdown
    score_inputs: ScoreInputs | None = None
    why_it_matters: str
    what_to_watch: str
    llm_model: str
    prompt_version: str
    raw: dict[str, Any] = Field(default_factory=dict)


class DailyBriefing(BaseModel):
    date: datetime
    category: str = ""
    briefing_focus: str = "balanced"
    headline: str
    summary: str
    why_it_matters: str
    what_to_watch: str
    references: list[ParsedArticle]
    llm_model: str
    prompt_version: str


class IngestRequest(BaseModel):
    source: FeedSource
    llm: UserLlmConfig
    provider_label: str = "Custom provider"
    llm_credential_id: str | None = None
    preferences: UserPreferences = Field(default_factory=UserPreferences)
    limit: int = Field(default=10, ge=1, le=50)
    crawl_concurrency: int = Field(default=3, ge=1, le=10)
    parse_concurrency: int = Field(default=2, ge=1, le=10)


class IngestResult(BaseModel):
    source_url: HttpUrl
    discovered: int
    skipped_duplicates: int = 0
    crawled: int
    parsed: int
    persisted: int = 0
    failures: list[str] = Field(default_factory=list)
    articles: list[ParsedArticle] = Field(default_factory=list)


class FeedSyncRequest(BaseModel):
    user_id: str
    provider_label: str | None = None
    source_id: str | None = None
    briefing_category: str | None = None
    briefing_focus: Literal["impact", "relevance", "balanced"] = "balanced"
    briefing_only: bool = False
    limit_per_source: int = Field(default=10, ge=1, le=50)


class SyncPreferences(BaseModel):
    user_id: str
    enabled: bool = False
    mode: str = Field(default="headlines", pattern="^(articles|headlines)$")
    frequency: str = Field(
        default="daily",
        pattern="^(hourly|every_6_hours|daily|weekdays|weekly)$",
    )
    preferred_time: str = Field(default="08:00", pattern=r"^\d{2}:\d{2}(:\d{2})?$")
    timezone: str = "UTC"
    limit_per_source: int = Field(default=10, ge=1, le=50)
    last_scheduled_at: datetime | None = None
    next_run_at: datetime | None = None


class FeedSyncResult(BaseModel):
    user_id: str
    source_count: int
    discovered: int = 0
    skipped_duplicates: int = 0
    crawled: int = 0
    parsed: int = 0
    persisted: int = 0
    failures: list[str] = Field(default_factory=list)
    sources: list[IngestResult] = Field(default_factory=list)


class HeadlineSyncResult(BaseModel):
    user_id: str
    feed_sync: FeedSyncResult
    briefing: DailyBriefing | None = None
    failures: list[str] = Field(default_factory=list)


class BriefingRequest(BaseModel):
    user_id: str
    articles: list[ParsedArticle]
    llm: UserLlmConfig
    preferences: UserPreferences = Field(default_factory=UserPreferences)
    briefing_focus: str = "balanced"
