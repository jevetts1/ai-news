import { ExternalLink, Gauge, RadioTower, Sparkles } from 'lucide-react';
import type { Article, BriefingFocus, DailyBriefing, DailyBriefingReference } from '../../types/news';
import { formatRelativeTime } from '../../utils/formatters';
import { EmptyState } from '../ui/EmptyState';

interface HeadlinesBriefingProps {
  articles: Article[];
  briefing: DailyBriefing | null;
  briefingFocus: BriefingFocus;
  onBriefingFocusChange: (focus: BriefingFocus) => void;
}

interface BriefingDisplayReference {
  id: string;
  title: string;
  summary: string;
  url: string;
  sourceName: string;
  publishedAt: string | null;
  theme: string;
  tags: string[];
  score: {
    impact: number;
    relevance: number;
  };
}

const headingPattern = /^(#{2,4})\s+(.+)$/;
const bulletPattern = /^[-*]\s+(.+)$/;

const renderBriefingMarkdown = (text: string) => {
  const blocks = text
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);

  return blocks.map((block, index) => {
    const lines = block
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    const [firstLine] = lines;
    const headingMatch = firstLine?.match(headingPattern);

    if (headingMatch) {
      const Heading = headingMatch[1].length === 2 ? 'h3' : 'h4';
      const body = lines.slice(1).join(' ');

      return (
        <section className="briefing-markdown__section" key={`${index}-${headingMatch[2]}`}>
          <Heading>{headingMatch[2]}</Heading>
          {body ? <p>{body}</p> : null}
        </section>
      );
    }

    const bulletItems = lines.map((line) => line.match(bulletPattern)?.[1]);
    if (bulletItems.every(Boolean)) {
      return (
        <ul key={`${index}-${lines[0]}`}>
          {bulletItems.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      );
    }

    return <p key={`${index}-${lines[0]}`}>{lines.join('\n')}</p>;
  });
};

const fromBriefingReference = (reference: DailyBriefingReference, index: number): BriefingDisplayReference => ({
  id: `${reference.url}-${index}`,
  title: reference.title,
  summary: reference.summary,
  url: reference.url,
  sourceName: reference.category || 'Briefing reference',
  publishedAt: null,
  theme: reference.category,
  tags: reference.tags ?? [],
  score: {
    impact: reference.scores?.impact ?? 0,
    relevance: reference.scores?.relevance ?? 0,
  },
});

const fromArticle = (article: Article): BriefingDisplayReference => ({
  id: article.id,
  title: article.title,
  summary: article.summary,
  url: article.url,
  sourceName: article.sourceName,
  publishedAt: article.publishedAt,
  theme: article.themes[0] ?? '',
  tags: article.tags,
  score: article.score,
});

export const HeadlinesBriefing = ({ articles, briefing, briefingFocus, onBriefingFocusChange }: HeadlinesBriefingProps) => {
  const references = briefing?.articleReferences?.length
    ? briefing.articleReferences.map(fromBriefingReference)
    : articles.map(fromArticle);
  const [leadHeadline] = references;

  if (!leadHeadline) {
    return (
      <EmptyState
        title="No brief yet"
        description="Once matching parsed articles are available, the brief references will appear here."
      />
    );
  }

  const averageImpact = Math.round(
    references.reduce((total, reference) => total + reference.score.impact, 0) / references.length,
  );
  const strongestSignals = references.slice(0, 3);

  return (
    <section className="headlines-briefing" aria-label="Today's brief">
      <article className="ai-briefing">
        <div className="ai-briefing__body">
          <div className="lead-headline__meta">
            <div className="lead-headline__meta-items">
              <span>
                <Sparkles size={15} aria-hidden="true" />
                AI summary
              </span>
              <span>{references.length} references</span>
            </div>
            <div className="brief-focus-switch" aria-label="Brief ranking focus">
              {(['impact', 'relevance'] as const).map((focus) => (
                <button
                  type="button"
                  className={briefingFocus === focus ? 'is-active' : ''}
                  data-tone={focus}
                  key={focus}
                  onClick={() => onBriefingFocusChange(focus)}
                >
                  {focus[0].toUpperCase() + focus.slice(1)}
                </button>
              ))}
            </div>
          </div>
          <h2>{briefing?.headline ?? `Today is led by ${(leadHeadline.theme || 'emerging').toLowerCase()} signals`}</h2>
          <div className="briefing-markdown">{renderBriefingMarkdown(briefing?.summary ?? leadHeadline.summary)}</div>
          <div className="ai-briefing__sections">
            <section>
              <h3>Why it matters</h3>
              <div className="briefing-markdown briefing-markdown--compact">
                {renderBriefingMarkdown(
                  briefing?.whyItMatters ??
                    `The average overall impact score across today's briefing is ${averageImpact}, so the set is worth treating as a connected signal rather than casual background reading.`,
                )}
              </div>
            </section>
            <section>
              <h3>What to watch</h3>
              {briefing?.whatToWatch ? (
                <div className="briefing-markdown briefing-markdown--compact">{renderBriefingMarkdown(briefing.whatToWatch)}</div>
              ) : (
                <ul>
                  {strongestSignals.map((article) => (
                    <li key={article.id}>{article.title}</li>
                  ))}
                </ul>
              )}
            </section>
          </div>
          <div className="lead-headline__scores" aria-label="Briefing scores">
            <span>
              <Gauge size={16} aria-hidden="true" />
              Avg overall impact {averageImpact}
            </span>
            <span>Top overall impact {leadHeadline.score.impact}</span>
            <span>Top relevance to you {leadHeadline.score.relevance}</span>
          </div>
          <div className="lead-headline__footer">
            <div className="article-card__source">
              <RadioTower size={15} aria-hidden="true" />
              <span>Lead reference: {leadHeadline.sourceName}</span>
            </div>
            <a className="text-link" href={leadHeadline.url} target="_blank" rel="noreferrer">
              Open lead story
              <ExternalLink size={15} aria-hidden="true" />
            </a>
          </div>
        </div>
      </article>

      <aside className="ai-briefing__references" aria-label="Briefing references">
        <div className="home-panel-heading">
          <span className="eyebrow">References</span>
          <h2>{references.length} sources cited</h2>
        </div>
        <ol className="ai-briefing__reference-list">
          {references.map((reference) => (
            <li className="briefing-reference-card" key={reference.id}>
              <a className="briefing-reference-card__title" href={reference.url} target="_blank" rel="noreferrer">
                <span>{reference.title}</span>
                <ExternalLink size={14} aria-hidden="true" />
              </a>
              <div className="briefing-reference-card__meta">
                <span>{reference.sourceName}</span>
                {reference.publishedAt ? <span>{formatRelativeTime(reference.publishedAt)}</span> : null}
              </div>
              <div className="briefing-reference-card__scores">
                <span>Impact {reference.score.impact}</span>
                <span>Relevance {reference.score.relevance}</span>
              </div>
            </li>
          ))}
        </ol>
      </aside>
    </section>
  );
};
