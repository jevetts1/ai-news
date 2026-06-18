import asyncio

from pydantic import ValidationError

from signal_desk.models.news import CrawledArticle, ScoreBreakdown, UserLlmConfig, UserPreferences
from signal_desk.services.parser import ArticleParser


class FakeLlmClient:
    def __init__(self, response: dict[str, object]) -> None:
        self._response = response
        self._config = UserLlmConfig(
            base_url="https://llm.example.com/v1",
            api_key="test-key",
            model="test-model",
        )

    async def chat_json(self, **kwargs: object) -> dict[str, object]:
        return self._response


def test_score_breakdown_bounds() -> None:
    scores = ScoreBreakdown(impact=75, relevance=80)

    assert scores.impact == 75


def test_score_breakdown_rejects_out_of_range_values() -> None:
    try:
        ScoreBreakdown(impact=101, relevance=80)
    except ValidationError:
        return

    raise AssertionError("expected score validation to fail")


def test_score_breakdown_rejects_user_fit() -> None:
    try:
        ScoreBreakdown(impact=75, relevance=80, user_fit=60)
    except ValidationError:
        return

    raise AssertionError("expected user_fit validation to fail")


def test_article_parser_accepts_default_and_user_created_themes() -> None:
    parser = ArticleParser()
    preferences = UserPreferences(categories=["Quantum computing"])

    assert parser._validated_theme("technology", preferences) == "Technology"
    assert parser._validated_theme("Quantum computing", preferences) == "Quantum computing"


def test_article_parser_rejects_unsupported_themes() -> None:
    parser = ArticleParser()
    preferences = UserPreferences(categories=["Quantum computing"])

    try:
        parser._validated_theme("Unexpected model-made theme", preferences)
    except ValueError:
        return

    raise AssertionError("expected unsupported theme validation to fail")


def test_article_parser_computes_final_scores_from_component_averages() -> None:
    asyncio.run(_run_component_average_test())


async def _run_component_average_test() -> None:
    parser = ArticleParser()
    preferences = UserPreferences(
        categories=["Quantum computing", "Semiconductors"],
        relevance_notes="Interested in frontier hardware and practical AI infrastructure.",
    )
    article = CrawledArticle(
        source_url="https://example.com/rss.xml",
        url="https://example.com/story",
        title="Quantum chips improve AI infrastructure",
        text="Article body with enough detail for parsing. " * 20,
    )

    parsed = await parser.parse(article, FakeLlmClient(_aggregate_response()), preferences)  # type: ignore[arg-type]

    assert parsed.scores.impact == 60
    assert parsed.scores.relevance == 58
    assert parsed.raw["scores"] == {"impact": 60, "relevance": 58}
    assert parsed.score_inputs is not None
    assert [
        alignment.theme for alignment in parsed.score_inputs.relevance.theme_alignments
    ] == ["Quantum computing", "Semiconductors"]


def test_article_parser_rejects_missing_user_theme_alignment() -> None:
    asyncio.run(_run_missing_theme_alignment_test())


async def _run_missing_theme_alignment_test() -> None:
    parser = ArticleParser()
    preferences = UserPreferences(categories=["Quantum computing", "Semiconductors"])
    response = _aggregate_response()
    score_inputs = response["score_inputs"]
    assert isinstance(score_inputs, dict)
    relevance = score_inputs["relevance"]
    assert isinstance(relevance, dict)
    relevance["theme_alignments"] = relevance["theme_alignments"][:1]
    article = CrawledArticle(
        source_url="https://example.com/rss.xml",
        url="https://example.com/story",
        title="Quantum chips improve AI infrastructure",
        text="Article body with enough detail for parsing. " * 20,
    )

    try:
        await parser.parse(article, FakeLlmClient(response), preferences)  # type: ignore[arg-type]
    except ValueError as error:
        assert "invalid relevance theme alignments" in str(error)
        return

    raise AssertionError("expected missing user theme alignment validation to fail")


def _component(score: int) -> dict[str, object]:
    return {
        "score": score,
        "reasoning": "This component has enough evidence to justify the score.",
    }


def _aggregate_response() -> dict[str, object]:
    return {
        "theme": "Technology",
        "summary": "This is a useful neutral summary of the article for the reader.",
        "tags": ["ai", "chips"],
        "score_inputs": {
            "impact": {
                "consequence_scale": _component(80),
                "downstream_effects": _component(60),
                "novelty": _component(40),
                "urgency": _component(20),
                "credibility": _component(100),
            },
            "relevance": {
                "theme_alignments": [
                    {"theme": "Quantum computing", **_component(100)},
                    {"theme": "Semiconductors", **_component(50)},
                ],
                "user_summary_alignment": _component(25),
            },
        },
        "why_it_matters": "This matters because it affects AI infrastructure investment.",
        "what_to_watch": "Watch whether the reported chip gains survive broader testing.",
    }
