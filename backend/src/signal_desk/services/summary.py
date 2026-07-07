import json
from datetime import UTC, datetime

from pydantic import BaseModel, Field, ValidationError

from signal_desk.models.news import DailyBriefing, ParsedArticle, UserPreferences
from signal_desk.services.llm import LlmClient
from signal_desk.services.prompts import BRIEFING_PROMPT_VERSION, BRIEFING_SYSTEM_PROMPT


class BriefingOutput(BaseModel):
    headline: str = Field(min_length=10)
    briefing_reasoning: str = Field(default="")
    summary: str = Field(min_length=40)
    why_it_matters: str = Field(min_length=20)
    what_to_watch: str = Field(min_length=20)


class SummaryService:
    async def build_daily_briefing(
        self,
        articles: list[ParsedArticle],
        llm_client: LlmClient,
        preferences: UserPreferences,
        briefing_category: str | None = None,
        briefing_focus: str = "balanced",
    ) -> DailyBriefing:
        focus = (
            briefing_focus
            if briefing_focus in {"impact", "relevance", "balanced"}
            else "balanced"
        )
        top_articles = sorted(
            articles,
            key=lambda item: self._sort_key(item, focus),
            reverse=True,
        )[:8]
        raw = await llm_client.chat_json(
            system_prompt=BRIEFING_SYSTEM_PROMPT,
            user_prompt=self._user_prompt(top_articles, preferences, briefing_category, focus),
            operation="daily_briefing",
        )
        try:
            briefing = BriefingOutput.model_validate(raw)
        except ValidationError as error:
            raise ValueError(f"LLM briefing failed validation: {error}") from error

        return DailyBriefing(
            date=datetime.now(UTC),
            category=(briefing_category or "").strip(),
            briefing_focus=focus,
            headline=briefing.headline,
            summary=briefing.summary,
            why_it_matters=briefing.why_it_matters,
            what_to_watch=briefing.what_to_watch,
            references=top_articles,
            llm_model=llm_client._config.model,
            prompt_version=BRIEFING_PROMPT_VERSION,
        )

    def _sort_key(self, article: ParsedArticle, focus: str) -> tuple[float, int, int]:
        if focus == "impact":
            return (article.scores.impact, article.scores.relevance, 0)
        if focus == "relevance":
            return (article.scores.relevance, article.scores.impact, 0)
        return (
            (article.scores.impact + article.scores.relevance) / 2,
            article.scores.impact,
            article.scores.relevance,
        )

    def _user_prompt(
        self,
        articles: list[ParsedArticle],
        preferences: UserPreferences,
        briefing_category: str | None,
        briefing_focus: str,
    ) -> str:
        payload = {
            "user_themes": preferences.categories,
            "user_relevance_notes": preferences.relevance_notes,
            "briefing_category": (briefing_category or "").strip() or "General",
            "briefing_focus": briefing_focus,
            "articles": [article.model_dump(mode="json") for article in articles],
        }
        return json.dumps(payload, ensure_ascii=False)
