import { useMemo, useState } from 'react';
import type { Article, NewsFilters } from '../types/news';

const defaultFilters: NewsFilters = {
  query: '',
  sourceCategory: 'All',
  theme: 'All',
  readFilter: 'all',
  sortBy: 'newest',
  minimumImpact: 0,
  minimumRelevance: 0,
};

const sortArticles = (articles: Article[], sortBy: NewsFilters['sortBy']) => {
  return [...articles].sort((first, second) => {
    if (sortBy === 'oldest') {
      return new Date(first.publishedAt).getTime() - new Date(second.publishedAt).getTime();
    }

    if (sortBy === 'impact') {
      return second.score.impact - first.score.impact;
    }

    if (sortBy === 'relevance') {
      return second.score.relevance - first.score.relevance;
    }

    return new Date(second.publishedAt).getTime() - new Date(first.publishedAt).getTime();
  });
};

export const useArticleFilters = (articles: Article[]) => {
  const [filters, setFilters] = useState<NewsFilters>(defaultFilters);

  const filteredArticles = useMemo(() => {
    const query = filters.query.trim().toLowerCase();

    const filtered = articles.filter((article) => {
      const matchesQuery =
        query.length === 0 ||
        [article.title, article.summary, article.sourceName, article.sourceCategory, ...article.themes, ...article.tags]
          .join(' ')
          .toLowerCase()
          .includes(query);
      const matchesSourceCategory =
        filters.sourceCategory === 'All' || article.sourceCategory === filters.sourceCategory;
      const matchesTheme = filters.theme === 'All' || article.themes.includes(filters.theme);
      const matchesReadState =
        filters.readFilter === 'all' ||
        (filters.readFilter === 'read' ? article.isRead : !article.isRead);
      const matchesScores =
        article.score.impact >= filters.minimumImpact &&
        article.score.relevance >= filters.minimumRelevance;

      return matchesQuery && matchesSourceCategory && matchesTheme && matchesReadState && matchesScores;
    });

    return sortArticles(filtered, filters.sortBy);
  }, [articles, filters]);

  return {
    filters,
    filteredArticles,
    setFilters,
    resetFilters: () => setFilters(defaultFilters),
  };
};
