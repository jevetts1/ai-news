import type { Article } from '../../types/news';
import { ArticleCard } from './ArticleCard';
import { EmptyState } from '../ui/EmptyState';

interface ArticleListProps {
  articles: Article[];
  onReadChange: (articleId: string, isRead: boolean) => void;
}

export const ArticleList = ({ articles, onReadChange }: ArticleListProps) => {
  if (articles.length === 0) {
    return (
      <EmptyState
        title="No matching stories"
        description="Try widening the source category, theme, score, search, or read-state filters."
      />
    );
  }

  return (
    <section className="article-list" aria-label="Ranked article list">
      {articles.map((article) => (
        <ArticleCard key={article.id} article={article} onReadChange={onReadChange} />
      ))}
    </section>
  );
};
