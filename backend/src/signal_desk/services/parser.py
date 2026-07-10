import json

from pydantic import BaseModel, Field, ValidationError, model_validator

from signal_desk.domain.themes import allowed_news_themes
from signal_desk.models.news import (
    CrawledArticle,
    ParsedArticle,
    RelevanceScoreInputs,
    ScoreBreakdown,
    ScoreInputs,
    ScoreReasoning,
    UserPreferences,
)
from signal_desk.services.llm import LlmClient
from signal_desk.services.prompts import ARTICLE_PARSE_PROMPT_VERSION, ARTICLE_PARSE_SYSTEM_PROMPT


class ArticleParseOutput(BaseModel):
    summary: str = Field(min_length=20)
    theme: str | None = Field(default=None, min_length=2)
    category: str | None = Field(default=None, min_length=2)
    tags: list[str] = Field(default_factory=list)
    score_inputs: ScoreInputs
    why_it_matters: str = Field(min_length=20)
    what_to_watch: str = Field(min_length=20)

    @model_validator(mode="after")
    def require_theme(self) -> "ArticleParseOutput":
        if not self.theme and not self.category:
            raise ValueError("theme is required")
        return self


class ArticleParser:
    async def parse(
        self,
        article: CrawledArticle,
        llm_client: LlmClient,
        preferences: UserPreferences,
    ) -> ParsedArticle:
        raw = await llm_client.chat_json(
            system_prompt=ARTICLE_PARSE_SYSTEM_PROMPT,
            user_prompt=self._user_prompt(article, preferences),
            operation="article_parse",
        )
        try:
            parsed = ArticleParseOutput.model_validate(raw)
        except ValidationError as error:
            raise ValueError(f"LLM article parse failed validation: {error}") from error

        theme = self._validated_theme(parsed.theme or parsed.category or "", preferences)
        relevance_inputs = self._validated_relevance_inputs(parsed.score_inputs, preferences)
        normalized_score_inputs = parsed.score_inputs.model_copy(
            update={"relevance": relevance_inputs},
        )
        final_scores = self._final_scores(normalized_score_inputs)
        score_reasoning = self._score_reasoning(normalized_score_inputs)
        raw_with_computed_scores = {
            **raw,
            "score_inputs": normalized_score_inputs.model_dump(),
            "scores": final_scores.model_dump(),
            "score_reasoning": score_reasoning.model_dump(),
        }

        return ParsedArticle(
            url=article.canonical_url or article.url,
            title=article.title,
            summary=parsed.summary,
            category=theme,
            tags=parsed.tags,
            score_reasoning=score_reasoning,
            scores=final_scores,
            score_inputs=normalized_score_inputs,
            why_it_matters=parsed.why_it_matters,
            what_to_watch=parsed.what_to_watch,
            llm_model=llm_client._config.model,
            prompt_version=ARTICLE_PARSE_PROMPT_VERSION,
            raw=raw_with_computed_scores,
        )

    def _user_prompt(self, article: CrawledArticle, preferences: UserPreferences) -> str:
        allowed_themes = allowed_news_themes(preferences.categories)
        payload = {
            "allowed_themes": allowed_themes,
            "user_themes": preferences.categories,
            "user_relevance_notes": preferences.relevance_notes,
            "article": {
                "title": article.title,
                "url": str(article.url),
                "excerpt": article.excerpt,
                "text": article.text[:18000],
            },
        }
        return json.dumps(payload, ensure_ascii=False)

    def _validated_theme(self, theme: str, preferences: UserPreferences) -> str:
        allowed_themes = allowed_news_themes(preferences.categories)
        allowed_by_key = {
            allowed_theme.casefold(): allowed_theme
            for allowed_theme in allowed_themes
        }
        normalized = " ".join(theme.split()).strip()
        selected_theme = allowed_by_key.get(normalized.casefold())

        if selected_theme is None:
            raise ValueError(
                f"LLM article parse returned unsupported theme {theme!r}; "
                "theme must be one of allowed_themes"
            )

        return selected_theme

    def _validated_relevance_inputs(
        self,
        score_inputs: ScoreInputs,
        preferences: UserPreferences,
    ) -> RelevanceScoreInputs:
        expected_themes = [theme for theme in preferences.categories if theme.strip()]
        expected_theme_keys = {theme.casefold() for theme in expected_themes}
        alignments_by_key = {
            alignment.theme.casefold(): alignment
            for alignment in score_inputs.relevance.theme_alignments
        }
        missing_themes = [
            theme for theme in expected_themes if theme.casefold() not in alignments_by_key
        ]
        unexpected_themes = [
            alignment.theme
            for alignment in score_inputs.relevance.theme_alignments
            if alignment.theme.casefold() not in expected_theme_keys
        ]

        if missing_themes or unexpected_themes:
            raise ValueError(
                "LLM article parse returned invalid relevance theme alignments; "
                f"missing={missing_themes}, unexpected={unexpected_themes}"
            )

        ordered_alignments = [
            alignments_by_key[theme.casefold()].model_copy(update={"theme": theme})
            for theme in expected_themes
        ]
        return score_inputs.relevance.model_copy(
            update={"theme_alignments": ordered_alignments},
        )

    def _final_scores(self, score_inputs: ScoreInputs) -> ScoreBreakdown:
        impact = score_inputs.impact
        mapped = {
            "scale": self._map_rubric_to_display(impact.scale.score),
            "severity": self._map_rubric_to_display(impact.severity.score),
            "ripple": self._map_rubric_to_display(impact.ripple.score),
            "staying_power": self._map_rubric_to_display(impact.staying_power.score),
            "surprise": self._map_rubric_to_display(impact.surprise.score),
            "confidence": self._map_rubric_to_display(impact.confidence.score),
            "urgency": self._map_rubric_to_display(impact.urgency.score),
        }

        weighted_sum = (
            mapped["scale"] * 0.25
            + mapped["severity"] * 0.25
            + mapped["ripple"] * 0.15
            + mapped["staying_power"] * 0.15
            + mapped["surprise"] * 0.10
            + mapped["confidence"] * 0.05
            + mapped["urgency"] * 0.05
        )

        relevance_scores = [
            alignment.score for alignment in score_inputs.relevance.theme_alignments
        ] + [score_inputs.relevance.user_summary_alignment.score]

        return ScoreBreakdown(
            impact=round(weighted_sum),
            relevance=self._average_score(relevance_scores),
        )

    def _map_rubric_to_display(self, raw_score: float) -> float:
        """Piecewise linear mapping from 0-5 rubric score to 0-100 display score.

        Anchor points: 0→0, 1→10, 2→30, 3→50, 4→75, 5→100
        """
        clamped = max(0.0, min(5.0, raw_score))

        if clamped <= 1:
            return clamped * 10
        elif clamped <= 2:
            return 10 + (clamped - 1) * 20
        elif clamped <= 3:
            return 30 + (clamped - 2) * 20
        elif clamped <= 4:
            return 50 + (clamped - 3) * 25
        else:
            return 75 + (clamped - 4) * 25

    def _score_reasoning(self, score_inputs: ScoreInputs) -> ScoreReasoning:
        impact = score_inputs.impact
        relevance = score_inputs.relevance
        theme_summary = ", ".join(
            f"{alignment.theme}: {alignment.score}"
            for alignment in relevance.theme_alignments
        ) or "no user themes provided"
        return ScoreReasoning(
            impact=(
                f"Aggregate of scale {impact.scale.score}, "
                f"severity {impact.severity.score}, "
                f"ripple {impact.ripple.score}, "
                f"staying power {impact.staying_power.score}, "
                f"surprise {impact.surprise.score}, "
                f"confidence {impact.confidence.score}, "
                f"and urgency {impact.urgency.score}."
            ),
            relevance=(
                f"Aggregate of theme alignments ({theme_summary}) and user summary "
                f"alignment {relevance.user_summary_alignment.score}."
            ),
        )

    def _average_score(self, scores: list[float]) -> int:
        if not scores:
            return 0
        return round(sum(scores) / len(scores))
