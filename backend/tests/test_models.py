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

    assert parsed.scores.impact == 56
    assert parsed.scores.relevance == 58
    assert parsed.raw["scores"] == {"impact": 56, "relevance": 58}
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
                "scale": _component(4),
                "severity": _component(4),
                "ripple": _component(3),
                "staying_power": _component(2),
                "surprise": _component(1),
                "confidence": _component(5),
                "urgency": _component(1),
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


def test_rubric_mapping_anchor_points() -> None:
    """Verify piecewise linear mapping at each anchor point."""
    parser = ArticleParser()

    assert parser._map_rubric_to_display(0) == 0
    assert parser._map_rubric_to_display(1) == 10
    assert parser._map_rubric_to_display(2) == 30
    assert parser._map_rubric_to_display(3) == 50
    assert parser._map_rubric_to_display(4) == 75
    assert parser._map_rubric_to_display(5) == 100


def test_rubric_mapping_interpolation() -> None:
    """Verify piecewise linear mapping between anchor points."""
    parser = ArticleParser()

    assert parser._map_rubric_to_display(0.5) == 5
    assert parser._map_rubric_to_display(1.5) == 20
    assert parser._map_rubric_to_display(2.7) == 44  # 30 + 0.7 * 20 = 44
    assert parser._map_rubric_to_display(3.5) == 62.5  # 50 + 0.5 * 25 = 62.5
    assert parser._map_rubric_to_display(4.2) == 80  # 75 + 0.2 * 25 = 80


def test_rubric_mapping_clamping() -> None:
    """Scores outside [0, 5] are clamped before mapping."""
    parser = ArticleParser()

    assert parser._map_rubric_to_display(-1) == 0
    assert parser._map_rubric_to_display(-0.5) == 0
    assert parser._map_rubric_to_display(5.5) == 100
    assert parser._map_rubric_to_display(10) == 100


def test_weighted_average_all_same() -> None:
    """When all rubric scores are equal, the weighted average matches the mapping."""
    parser = ArticleParser()

    # All components at rubric 3 → mapped to 50 → weighted average = 50
    mapped = parser._map_rubric_to_display(3)
    assert mapped == 50

    weighted_sum = (
        mapped * 0.25
        + mapped * 0.25
        + mapped * 0.15
        + mapped * 0.15
        + mapped * 0.10
        + mapped * 0.05
        + mapped * 0.05
    )
    assert round(weighted_sum) == 50


def test_weighted_average_respects_weights() -> None:
    """Higher-weight components have more influence on the final score."""
    parser = ArticleParser()

    # scale and severity high, everything else low
    high = parser._map_rubric_to_display(5)  # 100
    low = parser._map_rubric_to_display(1)  # 10

    weighted_sum = (
        high * 0.25  # scale
        + high * 0.25  # severity
        + low * 0.15  # ripple
        + low * 0.15  # staying_power
        + low * 0.10  # surprise
        + low * 0.05  # confidence
        + low * 0.05  # urgency
    )
    # 100*0.25 + 100*0.25 + 10*0.50 = 25 + 25 + 5 = 55
    assert round(weighted_sum) == 55


def test_rubric_mapping_example_from_spec() -> None:
    """Verify the example from the specification: 2.7 → 44."""
    parser = ArticleParser()

    # 2.7: between (2,30) and (3,50): 30 + 0.7 * (50-30) = 44
    assert parser._map_rubric_to_display(2.7) == 44
