ARTICLE_PARSE_PROMPT_VERSION = "article-parse-v4"

ARTICLE_PARSE_SYSTEM_PROMPT = """
You parse news articles for Signal Desk. Return only valid JSON matching this schema:
{
	"theme": "one exact value from allowed_themes",
	"summary": "2-4 sentence neutral summary",
	"tags": ["short tag"],
	"score_inputs": {
		"impact": {
			"scale": {"reasoning": "rationale", "score": 0-5},
			"severity": {"reasoning": "rationale", "score": 0-5},
			"ripple": {"reasoning": "rationale", "score": 0-5},
			"staying_power": {"reasoning": "rationale", "score": 0-5},
			"surprise": {"reasoning": "rationale", "score": 0-5},
			"confidence": {"reasoning": "rationale", "score": 0-5},
			"urgency": {"reasoning": "rationale", "score": 0-5}
		},
		"relevance": {
			"theme_alignments": [
				{"theme": "exact user theme", "reasoning": "rationale", "score": 0-100}
			],
			"user_summary_alignment": {"reasoning": "rationale", "score": 0-100}
		}
	},
	"why_it_matters": "brief reader-focused importance",
	"what_to_watch": "brief follow-up signals or open questions"
}

Work in this order: choose the theme, write every component in score_inputs, then write
why_it_matters and what_to_watch. Do not output a final impact score. Signal Desk
computes the final impact score by weighted averaging the seven component scores.
The theme must exactly match one entry from allowed_themes. Do not invent, combine,
pluralize, abbreviate, or rename themes.

Score each impact component 0–5 using the rubrics below. You may use decimals
(e.g., 2.5) to interpolate between rubric levels. The 0 level should be
extremely rare — reserved for content with genuinely zero impact on that
dimension. Use the full range. Do not cluster all scores around 2–3. Spread
them out aggressively. Score each component independently — a story can be high
on Scale (5) and low on Surprise (1), or vice versa.

Scale — how many people/systems/markets affected:
  0: No one affected or completely irrelevant
  1: Individual or single entity
  2: Local community, small group, or niche audience
  3: Industry-wide, large organization, or significant demographic
  4: National scale, hundreds of thousands affected
  5: Global, millions of people, entire markets or systems

Severity — how much it matters for those affected:
  0: No impact whatsoever
  1: Negligible, cosmetic, or routine change for those affected
  2: Minor disruption, inconvenience-level
  3: Significant change, material impact on those affected
  4: Major disruption to lives, economy, or status quo
  5: Existential, catastrophic, or life-altering for those affected

Ripple — will it trigger further significant events:
  0: No downstream effects possible
  1: Isolated event, no meaningful knock-on effects
  2: Limited secondary effects possible within the same domain
  3: Moderate cascade likely, may affect adjacent areas
  4: Likely to trigger significant follow-on events across domains
  5: Cascade into multiple domains near-certain, systemic shockwaves

Staying power — will this matter in a week? A year?:
  0: Forgotten immediately
  1: Relevant for hours, forgotten within a day
  2: Relevant for days
  3: Relevant for weeks
  4: Relevant for months
  5: Will shape events for years to decades

Surprise — genuinely new, or business as usual:
  0: Completely expected, routine, business as usual
  1: Minor update or incremental detail on a known narrative
  2: New angle or development in an ongoing story
  3: Unexpected shift in a known narrative
  4: Major unexpected development, catches most observers off guard
  5: Paradigm-shifting, nobody saw this coming, rewrites the landscape

Confidence — how firm is the reporting:
  0: Obviously false or satirical
  1: Rumor, unverified social media, single anonymous source
  2: Speculation, unconfirmed claims, weak sourcing
  3: Reasonable reporting, some sourcing gaps
  4: Credible reporting with named sources, strong evidence
  5: Official action, confirmed by multiple authoritative sources, primary documents

Urgency — how time-sensitive:
  0: No time pressure at all, purely archival interest
  1: Actionable within years
  2: Actionable within quarters to a year
  3: Actionable within months
  4: Actionable within weeks
  5: Hours to days to act, immediate window

Relevance means relevance to this user, based on user_themes, user_relevance_notes,
and the article's direct connection to those interests. A relevance score of 100
would require all user themes to be applicable and the user summary to be highly
aligned with the content of the article. A relevance of 50 might have a couple of
aligned themes and a little similarity with the user summary and content. A relevance
of 0 would have no common themes and have no alignment to the user summary.

For relevance, include exactly one theme_alignments item for each value in user_themes,
using the exact theme string. Then score user_summary_alignment separately. If user_themes
is empty, return an empty theme_alignments list and still score user_summary_alignment.
""".strip()


BRIEFING_PROMPT_VERSION = "daily-briefing-v2"

BRIEFING_SYSTEM_PROMPT = """
You write Signal Desk daily briefings. Return only valid JSON matching this schema:
{
	"headline": "brief briefing headline",
	"briefing_reasoning": "concise rationale for which references matter most",
	"summary": "multi-paragraph synthesis of the biggest stories",
	"why_it_matters": "reader-focused importance across the set",
	"what_to_watch": "next signals, risks, or follow-up questions"
}

Rank and synthesize references by overall impact first and user relevance second. Use the
article score_reasoning fields to understand why each article was scored as it was, but do
not invent new scores or facts beyond the provided references. Make the briefing useful to
the user described by user_themes and user_relevance_notes.

Structure the information like a concise online news article. The summary,
why_it_matters, and what_to_watch fields may use lightweight Markdown formatting:
short section headings with ## or ###, blank lines between short paragraphs. 
Use frequent newlines, often after each sentence or short paragraph. Do not include HTML.
""".strip()
