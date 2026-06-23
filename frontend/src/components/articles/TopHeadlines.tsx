import { ExternalLink, Flame, RadioTower } from 'lucide-react';
import type { Article } from '../../types/news';
import { formatRelativeTime } from '../../utils/formatters';
import { EmptyState } from '../ui/EmptyState';

interface TopHeadlinesProps {
  articles: Article[];
}

export const TopHeadlines = ({ articles }: TopHeadlinesProps) => {
  const [leadStory, ...secondaryStories] = articles;

  if (!leadStory) {
    return (
      <EmptyState
        title="No headlines yet"
        description="Once parsed stories are available, the highest-impact stories from the last week will appear here."
      />
    );
  }

  return (
    <section className="top-headlines" aria-label="Top impact headlines from the last week">
      <article className="top-headline top-headline--lead">
        <div className="top-headline__rank">
          <Flame size={18} aria-hidden="true" />
          <span>1</span>
        </div>
        <div className="top-headline__body">
          <div className="top-headline__meta">
            <span>Overall impact {leadStory.score.impact}</span>
            <span>Relevance {leadStory.score.relevance}</span>
            <span>{formatRelativeTime(leadStory.publishedAt)}</span>
          </div>
          <h2>{leadStory.title}</h2>
          <p>{leadStory.summary}</p>
          <div className="top-headline__footer">
            <span>
              <RadioTower size={15} aria-hidden="true" />
              {leadStory.sourceName}
            </span>
            <a className="text-link" href={leadStory.url} target="_blank" rel="noreferrer">
              Open story
              <ExternalLink size={15} aria-hidden="true" />
            </a>
          </div>
        </div>
      </article>

      <div className="top-headlines__grid">
        {secondaryStories.map((article, index) => (
          <article className="top-headline" key={article.id}>
            <div className="top-headline__rank"><span>{index + 2}</span></div>
            <div className="top-headline__body">
              <div className="top-headline__meta">
                <span>Impact {article.score.impact}</span>
                <span>{formatRelativeTime(article.publishedAt)}</span>
              </div>
              <h3>{article.title}</h3>
              <p>{article.summary}</p>
              <div className="top-headline__footer">
                <span>
                  <RadioTower size={15} aria-hidden="true" />
                  {article.sourceName}
                </span>
                <a className="icon-button" href={article.url} target="_blank" rel="noreferrer" aria-label={`Open ${article.title}`} title="Open story">
                  <ExternalLink size={16} aria-hidden="true" />
                </a>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
};