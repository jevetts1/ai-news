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
    ) -> DailyBriefing:
        top_articles = sorted(
            articles,
            key=lambda item: (item.scores.impact, item.scores.relevance),
            reverse=True,
        )[:8]
        raw = await llm_client.chat_json(
            system_prompt=BRIEFING_SYSTEM_PROMPT,
            user_prompt=self._user_prompt(top_articles, preferences),
            operation="daily_briefing",
        )
        try:
            briefing = BriefingOutput.model_validate(raw)
        except ValidationError as error:
            raise ValueError(f"LLM briefing failed validation: {error}") from error

        return DailyBriefing(
            date=datetime.now(UTC),
            headline=briefing.headline,
            summary=briefing.summary,
            why_it_matters=briefing.why_it_matters,
            what_to_watch=briefing.what_to_watch,
            references=top_articles,
            llm_model=llm_client._config.model,
            prompt_version=BRIEFING_PROMPT_VERSION,
        )

    def _user_prompt(self, articles: list[ParsedArticle], preferences: UserPreferences) -> str:
        payload = {
            "user_themes": preferences.categories,
            "user_relevance_notes": preferences.relevance_notes,
            "articles": [article.model_dump(mode="json") for article in articles],
        }
        return json.dumps(payload, ensure_ascii=False)
