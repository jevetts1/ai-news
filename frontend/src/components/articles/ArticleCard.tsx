import { CheckCircle2, Clock3, ExternalLink, RadioTower } from 'lucide-react';
import type { Article } from '../../types/news';
import { formatRelativeTime } from '../../utils/formatters';
import { ScoreMeter, ScoreMeterBreakdownItem } from '../ui/ScoreMeter';

interface ArticleCardProps {
  article: Article;
  onReadChange: (articleId: string, isRead: boolean) => void;
}

const impactBreakdown = (article: Article): ScoreMeterBreakdownItem[] => {
  const inputs = article.scoreInputs?.impact;

  if (!inputs) {
    return [];
  }

  return [
    { label: 'Scale', ...inputs.scale },
    { label: 'Severity', ...inputs.severity },
    { label: 'Ripple', ...inputs.ripple },
    { label: 'Staying power', ...inputs.stayingPower },
    { label: 'Surprise', ...inputs.surprise },
    { label: 'Confidence', ...inputs.confidence },
    { label: 'Urgency', ...inputs.urgency },
  ];
};

const relevanceBreakdown = (article: Article): ScoreMeterBreakdownItem[] => {
  const inputs = article.scoreInputs?.relevance;

  if (!inputs) {
    return [];
  }

  return [
    ...inputs.themeAlignments.map((alignment) => ({
      label: alignment.theme ? `Theme: ${alignment.theme}` : 'Theme alignment',
      score: alignment.score,
      reasoning: alignment.reasoning,
    })),
    { label: 'Preference notes', ...inputs.userSummaryAlignment },
  ];
};

export const ArticleCard = ({ article, onReadChange }: ArticleCardProps) => {
  const impactDetails = impactBreakdown(article);
  const relevanceDetails = relevanceBreakdown(article);

  return (
    <article className="article-card" data-read={article.isRead}>
      <div className="article-card__topline">
        <span>{formatRelativeTime(article.publishedAt)}</span>
        <span>
          <Clock3 size={14} aria-hidden="true" />
          {article.readingMinutes} min
        </span>
      </div>

      <div className="article-card__body">
        <div>
          <h2>{article.title}</h2>
          <p>{article.summary}</p>
        </div>

        <div className="article-card__scores" aria-label="LLM story scores">
          <ScoreMeter label="Overall impact" value={article.score.impact} tone="impact" breakdown={impactDetails} />
          <ScoreMeter label="Relevance to you" value={article.score.relevance} tone="relevance" breakdown={relevanceDetails} />
        </div>
      </div>

      <div className="article-card__meta">
        <div className="article-card__source">
          <RadioTower size={15} aria-hidden="true" />
          <span>{article.sourceName}</span>
          {article.sourceCategory ? <span>{article.sourceCategory}</span> : null}
        </div>
        <div className="article-card__categories">
          {article.themes.map((theme) => (
            <span key={theme}>{theme}</span>
          ))}
        </div>
      </div>

      <div className="article-card__footer">
        <button type="button" className="ghost-button" onClick={() => onReadChange(article.id, !article.isRead)}>
          <CheckCircle2 size={16} aria-hidden="true" />
          {article.isRead ? 'Mark unread' : 'Mark read'}
        </button>
        <a className="text-link" href={article.url} target="_blank" rel="noreferrer">
          Open story
          <ExternalLink size={15} aria-hidden="true" />
        </a>
      </div>
    </article>
  );
};
