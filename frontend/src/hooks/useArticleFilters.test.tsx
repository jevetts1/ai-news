import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useArticleFilters } from './useArticleFilters';
import type { Article } from '../types/news';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildArticle(overrides: Partial<Article> = {}): Article {
  return {
    id: 'article-1',
    title: 'Test Article Title',
    summary: 'This is a test article summary.',
    sourceId: 'source-1',
    sourceName: 'Test Source',
    sourceUrl: 'https://example.com',
    sourceCategory: 'Technology',
    publishedAt: '2024-01-01T00:00:00.000Z',
    themes: ['AI', 'Machine Learning'],
    score: { impact: 5, relevance: 5, novelty: 5, confidence: 5 },
    readingMinutes: 3,
    url: 'https://example.com/article',
    isRead: false,
    tags: ['ai', 'tech'],
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Suite
// ---------------------------------------------------------------------------

describe('useArticleFilters', () => {
  describe('default state', () => {
    it('returns all articles when no filters applied', () => {
      const articles = [
        buildArticle({ id: '1', title: 'Alpha' }),
        buildArticle({ id: '2', title: 'Beta' }),
      ];
      const { result } = renderHook(() => useArticleFilters(articles));

      expect(result.current.filteredArticles).toHaveLength(2);
      expect(result.current.filteredArticles).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: '1' }), expect.objectContaining({ id: '2' })]),
      );
    });

    it('default sort is newest', () => {
      const { result } = renderHook(() => useArticleFilters([]));
      expect(result.current.filters.sortBy).toBe('newest');
    });

    it('default filters have expected values', () => {
      const { result } = renderHook(() => useArticleFilters([]));
      expect(result.current.filters).toEqual({
        query: '',
        sourceCategory: 'All',
        theme: 'All',
        readFilter: 'all',
        sortBy: 'newest',
        minimumImpact: 0,
        minimumRelevance: 0,
      });
    });
  });

  describe('text search (query filter)', () => {
    const articles = [
      buildArticle({ id: '1', title: 'Quantum Computing Breakthrough', summary: '...', sourceName: 'Tech Times', sourceCategory: 'Science', themes: ['Physics'], tags: ['quantum'] }),
      buildArticle({ id: '2', title: 'AI in Healthcare', summary: 'Advances in AI for medicine', sourceName: 'Health Wire', sourceCategory: 'Health', themes: ['AI', 'Medicine'], tags: ['ai', 'health'] }),
      buildArticle({ id: '3', title: 'Stock Market Update', summary: 'Markets rally today', sourceName: 'Finance Daily', sourceCategory: 'Finance', themes: ['Economics'], tags: ['stocks'] }),
    ];

    it('filters by title match (case-insensitive)', () => {
      const { result } = renderHook(() => useArticleFilters(articles));
      act(() => { result.current.setFilters({ ...result.current.filters, query: 'quantum' }); });
      expect(result.current.filteredArticles).toHaveLength(1);
      expect(result.current.filteredArticles[0].id).toBe('1');
    });

    it('filters by summary match', () => {
      const { result } = renderHook(() => useArticleFilters(articles));
      act(() => { result.current.setFilters({ ...result.current.filters, query: 'medicine' }); });
      expect(result.current.filteredArticles).toHaveLength(1);
      expect(result.current.filteredArticles[0].id).toBe('2');
    });

    it('filters by source name match', () => {
      const { result } = renderHook(() => useArticleFilters(articles));
      act(() => { result.current.setFilters({ ...result.current.filters, query: 'finance daily' }); });
      expect(result.current.filteredArticles).toHaveLength(1);
      expect(result.current.filteredArticles[0].id).toBe('3');
    });

    it('filters by source category match', () => {
      const { result } = renderHook(() => useArticleFilters(articles));
      act(() => { result.current.setFilters({ ...result.current.filters, query: 'health' }); });
      expect(result.current.filteredArticles).toHaveLength(1);
      expect(result.current.filteredArticles[0].id).toBe('2');
    });

    it('filters by theme match', () => {
      const { result } = renderHook(() => useArticleFilters(articles));
      act(() => { result.current.setFilters({ ...result.current.filters, query: 'physics' }); });
      expect(result.current.filteredArticles).toHaveLength(1);
      expect(result.current.filteredArticles[0].id).toBe('1');
    });

    it('filters by tag match', () => {
      const { result } = renderHook(() => useArticleFilters(articles));
      act(() => { result.current.setFilters({ ...result.current.filters, query: 'stocks' }); });
      expect(result.current.filteredArticles).toHaveLength(1);
      expect(result.current.filteredArticles[0].id).toBe('3');
    });

    it('returns empty when no match', () => {
      const { result } = renderHook(() => useArticleFilters(articles));
      act(() => { result.current.setFilters({ ...result.current.filters, query: 'zzznonexistent' }); });
      expect(result.current.filteredArticles).toHaveLength(0);
    });
  });

  describe('source category filter', () => {
    const articles = [
      buildArticle({ id: '1', sourceCategory: 'Technology' }),
      buildArticle({ id: '2', sourceCategory: 'Health' }),
      buildArticle({ id: '3', sourceCategory: 'Finance' }),
    ];

    it('filters by matching source category', () => {
      const { result } = renderHook(() => useArticleFilters(articles));
      act(() => { result.current.setFilters({ ...result.current.filters, sourceCategory: 'Health' }); });
      expect(result.current.filteredArticles).toHaveLength(1);
      expect(result.current.filteredArticles[0].id).toBe('2');
    });

    it('All returns all articles', () => {
      const { result } = renderHook(() => useArticleFilters(articles));
      act(() => { result.current.setFilters({ ...result.current.filters, sourceCategory: 'All' }); });
      expect(result.current.filteredArticles).toHaveLength(3);
    });
  });

  describe('theme filter', () => {
    const articles = [
      buildArticle({ id: '1', themes: ['AI', 'Machine Learning'] }),
      buildArticle({ id: '2', themes: ['Medicine', 'Healthcare'] }),
      buildArticle({ id: '3', themes: ['AI', 'Robotics'] }),
    ];

    it('filters by matching theme in article.themes array', () => {
      const { result } = renderHook(() => useArticleFilters(articles));
      act(() => { result.current.setFilters({ ...result.current.filters, theme: 'AI' }); });
      expect(result.current.filteredArticles).toHaveLength(2);
      expect(result.current.filteredArticles.map((a) => a.id).sort()).toEqual(['1', '3']);
    });

    it('All returns all articles', () => {
      const { result } = renderHook(() => useArticleFilters(articles));
      act(() => { result.current.setFilters({ ...result.current.filters, theme: 'All' }); });
      expect(result.current.filteredArticles).toHaveLength(3);
    });
  });

  describe('read state filter', () => {
    const articles = [
      buildArticle({ id: '1', isRead: false }),
      buildArticle({ id: '2', isRead: true }),
      buildArticle({ id: '3', isRead: false }),
    ];

    it('unread returns only articles where isRead is false', () => {
      const { result } = renderHook(() => useArticleFilters(articles));
      act(() => { result.current.setFilters({ ...result.current.filters, readFilter: 'unread' }); });
      expect(result.current.filteredArticles).toHaveLength(2);
      expect(result.current.filteredArticles.map((a) => a.id).sort()).toEqual(['1', '3']);
    });

    it('read returns only articles where isRead is true', () => {
      const { result } = renderHook(() => useArticleFilters(articles));
      act(() => { result.current.setFilters({ ...result.current.filters, readFilter: 'read' }); });
      expect(result.current.filteredArticles).toHaveLength(1);
      expect(result.current.filteredArticles[0].id).toBe('2');
    });

    it('all returns all', () => {
      const { result } = renderHook(() => useArticleFilters(articles));
      act(() => { result.current.setFilters({ ...result.current.filters, readFilter: 'all' }); });
      expect(result.current.filteredArticles).toHaveLength(3);
    });
  });

  describe('score thresholds', () => {
    const articles = [
      buildArticle({ id: '1', score: { impact: 3, relevance: 8, novelty: 5, confidence: 5 } }),
      buildArticle({ id: '2', score: { impact: 7, relevance: 2, novelty: 5, confidence: 5 } }),
      buildArticle({ id: '3', score: { impact: 5, relevance: 5, novelty: 5, confidence: 5 } }),
    ];

    it('minImpact filters out articles with impact below threshold', () => {
      const { result } = renderHook(() => useArticleFilters(articles));
      act(() => { result.current.setFilters({ ...result.current.filters, minimumImpact: 5 }); });
      expect(result.current.filteredArticles).toHaveLength(2);
      expect(result.current.filteredArticles.map((a) => a.id).sort()).toEqual(['2', '3']);
    });

    it('minRelevance filters out articles with relevance below threshold', () => {
      const { result } = renderHook(() => useArticleFilters(articles));
      act(() => { result.current.setFilters({ ...result.current.filters, minimumRelevance: 5 }); });
      expect(result.current.filteredArticles).toHaveLength(2);
      expect(result.current.filteredArticles.map((a) => a.id).sort()).toEqual(['1', '3']);
    });

    it('articles at exactly the threshold are kept', () => {
      const { result } = renderHook(() => useArticleFilters(articles));
      act(() => { result.current.setFilters({ ...result.current.filters, minimumImpact: 5, minimumRelevance: 5 }); });
      expect(result.current.filteredArticles).toHaveLength(1);
      expect(result.current.filteredArticles[0].id).toBe('3');
    });
  });

  describe('sorting', () => {
    const articles = [
      buildArticle({ id: 'old', publishedAt: '2024-01-01T00:00:00.000Z', score: { impact: 2, relevance: 9, novelty: 5, confidence: 5 } }),
      buildArticle({ id: 'middle', publishedAt: '2024-06-15T00:00:00.000Z', score: { impact: 5, relevance: 5, novelty: 5, confidence: 5 } }),
      buildArticle({ id: 'new', publishedAt: '2024-12-31T00:00:00.000Z', score: { impact: 8, relevance: 1, novelty: 5, confidence: 5 } }),
    ];

    it('newest: descending by publishedAt', () => {
      const { result } = renderHook(() => useArticleFilters(articles));
      act(() => { result.current.setFilters({ ...result.current.filters, sortBy: 'newest' }); });
      expect(result.current.filteredArticles.map((a) => a.id)).toEqual(['new', 'middle', 'old']);
    });

    it('oldest: ascending by publishedAt', () => {
      const { result } = renderHook(() => useArticleFilters(articles));
      act(() => { result.current.setFilters({ ...result.current.filters, sortBy: 'oldest' }); });
      expect(result.current.filteredArticles.map((a) => a.id)).toEqual(['old', 'middle', 'new']);
    });

    it('impact: descending by score.impact', () => {
      const { result } = renderHook(() => useArticleFilters(articles));
      act(() => { result.current.setFilters({ ...result.current.filters, sortBy: 'impact' }); });
      expect(result.current.filteredArticles.map((a) => a.id)).toEqual(['new', 'middle', 'old']);
    });

    it('relevance: descending by score.relevance', () => {
      const { result } = renderHook(() => useArticleFilters(articles));
      act(() => { result.current.setFilters({ ...result.current.filters, sortBy: 'relevance' }); });
      expect(result.current.filteredArticles.map((a) => a.id)).toEqual(['old', 'middle', 'new']);
    });
  });

  describe('resetFilters', () => {
    it('resets all filters to defaults', () => {
      const { result } = renderHook(() => useArticleFilters([]));
      act(() => {
        result.current.setFilters({
          query: 'search',
          sourceCategory: 'Health',
          theme: 'AI',
          readFilter: 'unread',
          sortBy: 'impact',
          minimumImpact: 3,
          minimumRelevance: 4,
        });
      });
      expect(result.current.filters.query).toBe('search');

      act(() => { result.current.resetFilters(); });
      expect(result.current.filters).toEqual({
        query: '',
        sourceCategory: 'All',
        theme: 'All',
        readFilter: 'all',
        sortBy: 'newest',
        minimumImpact: 0,
        minimumRelevance: 0,
      });
    });

    it('filteredArticles returns all articles again after reset', () => {
      const articles = [
        buildArticle({ id: '1', sourceCategory: 'Technology' }),
        buildArticle({ id: '2', sourceCategory: 'Health' }),
      ];
      const { result } = renderHook(() => useArticleFilters(articles));

      act(() => { result.current.setFilters({ ...result.current.filters, sourceCategory: 'Health' }); });
      expect(result.current.filteredArticles).toHaveLength(1);

      act(() => { result.current.resetFilters(); });
      expect(result.current.filteredArticles).toHaveLength(2);
    });
  });

  describe('combined filters', () => {
    const articles = [
      buildArticle({ id: '1', title: 'AI in Medicine', sourceCategory: 'Health', themes: ['AI'], isRead: false, score: { impact: 8, relevance: 7, novelty: 5, confidence: 5 } }),
      buildArticle({ id: '2', title: 'AI in Finance', sourceCategory: 'Finance', themes: ['AI'], isRead: true, score: { impact: 6, relevance: 3, novelty: 5, confidence: 5 } }),
      buildArticle({ id: '3', title: 'Health Tech News', sourceCategory: 'Health', themes: ['Technology'], isRead: false, score: { impact: 4, relevance: 9, novelty: 5, confidence: 5 } }),
    ];

    it('multiple filters applied simultaneously (AND logic)', () => {
      const { result } = renderHook(() => useArticleFilters(articles));

      act(() => {
        result.current.setFilters({
          ...result.current.filters,
          query: 'ai',
          sourceCategory: 'Health',
          readFilter: 'unread',
          minimumImpact: 5,
        });
      });

      expect(result.current.filteredArticles).toHaveLength(1);
      expect(result.current.filteredArticles[0].id).toBe('1');
    });
  });
});
