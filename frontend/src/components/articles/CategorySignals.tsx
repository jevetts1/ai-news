import { ArrowRight, Layers3, RadioTower } from 'lucide-react';
import type { Article } from '../../types/news';
import { formatCompactNumber, formatRelativeTime } from '../../utils/formatters';

interface CategorySignalsProps {
  articles: Article[];
  categories: string[];
}

const bySignalStrength = (first: Article, second: Article) =>
  second.score.impact + second.score.relevance - (first.score.impact + first.score.relevance) ||
  new Date(second.publishedAt).getTime() - new Date(first.publishedAt).getTime();

const average = (values: number[]) =>
  values.length === 0 ? 0 : Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);

export const CategorySignals = ({ articles, categories }: CategorySignalsProps) => {
  const signals = categories
    .map((category) => {
      const categoryArticles = articles
        .filter((article) => article.sourceCategory === category || article.themes.includes(category))
        .sort(bySignalStrength);
      const [leadArticle] = categoryArticles;

      return {
        category,
        articles: categoryArticles.slice(0, 4),
        leadArticle,
        averageImpact: average(categoryArticles.map((article) => article.score.impact)),
      };
    })
    .filter((signal) => signal.leadArticle);

  if (signals.length === 0) {
    return null;
  }

  return (
    <section className="category-signals" aria-label="Category signals">
      <div className="category-signals__header">
        <div>
          <span className="eyebrow">Category signals</span>
          <h2>This week by category</h2>
        </div>
        <span>7d</span>
      </div>

      <div className="category-signals__grid">
        {signals.map(({ category, articles: signalArticles, leadArticle, averageImpact }) => (
          <article className="category-signal-card" key={category}>
            <div className="category-signal-card__topline">
              <span>{category}</span>
              <strong>{formatCompactNumber(signalArticles.length)}</strong>
            </div>
            <h3>{leadArticle.title}</h3>
            <p>{leadArticle.summary}</p>
            <div className="category-signal-card__meta">
              <span>
                <Layers3 size={14} aria-hidden="true" />
                Avg impact {averageImpact}
              </span>
              <span>
                <RadioTower size={14} aria-hidden="true" />
                {leadArticle.sourceName}
              </span>
              <span>{formatRelativeTime(leadArticle.publishedAt)}</span>
            </div>
            <div className="category-signal-card__links">
              {signalArticles.slice(1).map((article) => (
                <a href={article.url} target="_blank" rel="noreferrer" key={article.id}>
                  <span>{article.title}</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </a>
              ))}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
};
