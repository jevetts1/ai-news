import { Activity, CheckCircle2, Gauge, Newspaper, Target } from 'lucide-react';
import type { Article, RssSource } from '../../types/news';
import { formatCompactNumber } from '../../utils/formatters';

interface InsightSummaryProps {
  articles: Article[];
  sources: RssSource[];
  variant?: 'overview' | 'today' | 'source';
}

const average = (values: number[]) =>
  values.length === 0 ? 0 : Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);

export const InsightSummary = ({ articles, sources, variant = 'overview' }: InsightSummaryProps) => {
  const unreadStories = articles.filter((article) => !article.isRead).length;
  const activeSources = sources.filter((source) => source.enabled).length;

  const stats = variant === 'today'
    ? [
        { label: 'Stories today', value: articles.length, icon: Newspaper, compact: true },
        { label: "Today's average overall impact", value: average(articles.map((article) => article.score.impact)), icon: Activity },
        { label: "Today's average relevance to you", value: average(articles.map((article) => article.score.relevance)), icon: Target },
      ]
    : variant === 'source'
      ? [
          { label: 'Stories from this source', value: articles.length, icon: Newspaper, compact: true },
          { label: 'Unread', value: unreadStories, icon: CheckCircle2, compact: true },
          { label: 'Avg overall impact', value: average(articles.map((article) => article.score.impact)), icon: Activity },
          { label: 'Avg relevance to you', value: average(articles.map((article) => article.score.relevance)), icon: Target },
        ]
    : [
        { label: 'Stories tracked', value: articles.length, icon: Newspaper, compact: true },
        { label: 'Unread', value: unreadStories, icon: CheckCircle2, compact: true },
        { label: 'Avg overall impact', value: average(articles.map((article) => article.score.impact)), icon: Activity },
        { label: 'Active feeds', value: activeSources, icon: Gauge, compact: true },
      ];

  return (
    <section className={`summary-grid${variant === 'today' ? ' summary-grid--today' : ''}`} aria-label="News summary">
      {stats.map(({ label, value, icon: Icon, compact }) => (
        <div className="summary-card" key={label}>
          <Icon size={18} aria-hidden="true" />
          <span>{label}</span>
          <strong>{compact ? formatCompactNumber(value) : value}</strong>
        </div>
      ))}
    </section>
  );
};
