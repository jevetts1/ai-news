import { render, screen, within } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { InsightSummary } from './InsightSummary';
import type { Article, RssSource } from '../../types/news';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function createArticle(overrides: Partial<Article> = {}): Article {
  return {
    id: 'article-1',
    title: 'Test Article Title',
    summary: 'Test summary.',
    sourceId: 'source-1',
    sourceName: 'Test Source',
    sourceUrl: 'https://example.com/source',
    sourceCategory: 'Technology',
    publishedAt: new Date(Date.now() - 3600000).toISOString(),
    themes: ['AI'],
    score: { impact: 80, relevance: 90, novelty: 70, confidence: 85 },
    readingMinutes: 4,
    url: 'https://example.com/stories/test',
    isRead: false,
    tags: ['ai'],
    ...overrides,
  };
}

function createSource(overrides: Partial<RssSource> = {}): RssSource {
  return {
    id: 'source-1',
    name: 'Test Source',
    url: 'https://example.com/rss',
    categoryHint: 'Technology',
    enabled: true,
    lastSyncedAt: null,
    storyCount: 10,
    averageRelevance: 75,
    ...overrides,
  };
}

/** Returns summary cards as an array of HTMLElements for scoped queries. */
function getSummaryCards(): HTMLElement[] {
  return Array.from(document.querySelectorAll('.summary-card'));
}

// ---------------------------------------------------------------------------
// Suite
// ---------------------------------------------------------------------------

describe('InsightSummary', () => {
  describe('variant="overview" (default)', () => {
    it('shows the stories tracked stat', () => {
      const articles = [
        createArticle({ id: '1' }),
        createArticle({ id: '2' }),
        createArticle({ id: '3' }),
      ];

      render(
        <InsightSummary articles={articles} sources={[createSource()]} variant="overview" />,
      );

      const cards = getSummaryCards();
      // First card: Stories tracked = 3
      expect(within(cards[0]).getByText('Stories tracked')).toBeInTheDocument();
      expect(within(cards[0]).getByText('3')).toBeInTheDocument();
    });

    it('shows the unread count stat', () => {
      const articles = [
        createArticle({ id: '1', isRead: false }),
        createArticle({ id: '2', isRead: false }),
        createArticle({ id: '3', isRead: true }),
      ];

      render(
        <InsightSummary articles={articles} sources={[createSource()]} variant="overview" />,
      );

      const cards = getSummaryCards();
      // Second card: Unread = 2
      expect(within(cards[1]).getByText('Unread')).toBeInTheDocument();
      expect(within(cards[1]).getByText('2')).toBeInTheDocument();
    });

    it('shows average overall impact', () => {
      const articles = [
        createArticle({ id: '1', score: { impact: 80, relevance: 50, novelty: 50, confidence: 50 } }),
        createArticle({ id: '2', score: { impact: 90, relevance: 50, novelty: 50, confidence: 50 } }),
      ];

      render(
        <InsightSummary articles={articles} sources={[createSource()]} variant="overview" />,
      );

      const cards = getSummaryCards();
      // Third card: Avg overall impact = 85
      expect(within(cards[2]).getByText('Avg overall impact')).toBeInTheDocument();
      expect(within(cards[2]).getByText('85')).toBeInTheDocument();
    });

    it('shows active feeds count', () => {
      const sources = [
        createSource({ id: 's1', enabled: true }),
        createSource({ id: 's2', enabled: true }),
        createSource({ id: 's3', enabled: false }),
      ];

      render(<InsightSummary articles={[]} sources={sources} variant="overview" />);

      const cards = getSummaryCards();
      // Fourth card: Active feeds = 2
      expect(within(cards[3]).getByText('Active feeds')).toBeInTheDocument();
      expect(within(cards[3]).getByText('2')).toBeInTheDocument();
    });
  });

  describe('variant="today"', () => {
    it('shows stories today stat', () => {
      const articles = [createArticle({ id: '1' }), createArticle({ id: '2' })];

      render(
        <InsightSummary articles={articles} sources={[]} variant="today" />,
      );

      const cards = getSummaryCards();
      // First card: Stories today = 2
      expect(within(cards[0]).getByText('Stories today')).toBeInTheDocument();
      expect(within(cards[0]).getByText('2')).toBeInTheDocument();
    });

    it('shows today average overall impact', () => {
      const articles = [
        createArticle({ id: '1', score: { impact: 75, relevance: 50, novelty: 50, confidence: 50 } }),
        createArticle({ id: '2', score: { impact: 85, relevance: 50, novelty: 50, confidence: 50 } }),
      ];

      render(
        <InsightSummary articles={articles} sources={[]} variant="today" />,
      );

      const cards = getSummaryCards();
      // Second card: Today avg impact = 80
      expect(within(cards[1]).getByText("Today's average overall impact")).toBeInTheDocument();
      expect(within(cards[1]).getByText('80')).toBeInTheDocument();
    });

    it('shows today average relevance to you', () => {
      const articles = [
        createArticle({ id: '1', score: { impact: 50, relevance: 70, novelty: 50, confidence: 50 } }),
        createArticle({ id: '2', score: { impact: 50, relevance: 90, novelty: 50, confidence: 50 } }),
      ];

      render(
        <InsightSummary articles={articles} sources={[]} variant="today" />,
      );

      const cards = getSummaryCards();
      // Third card: Today avg relevance = 80
      expect(within(cards[2]).getByText("Today's average relevance to you")).toBeInTheDocument();
      expect(within(cards[2]).getByText('80')).toBeInTheDocument();
    });

    it('does not show active feeds stat (not present in today view)', () => {
      render(
        <InsightSummary articles={[createArticle()]} sources={[]} variant="today" />,
      );

      expect(screen.queryByText('Active feeds')).not.toBeInTheDocument();
    });
  });

  describe('variant="source"', () => {
    it('shows stories from this source stat', () => {
      const articles = [
        createArticle({ id: '1' }),
        createArticle({ id: '2' }),
        createArticle({ id: '3' }),
        createArticle({ id: '4' }),
      ];

      render(
        <InsightSummary articles={articles} sources={[]} variant="source" />,
      );

      const cards = getSummaryCards();
      // First card: Stories from this source = 4
      expect(within(cards[0]).getByText('Stories from this source')).toBeInTheDocument();
      expect(within(cards[0]).getByText('4')).toBeInTheDocument();
    });

    it('shows unread count', () => {
      const articles = [
        createArticle({ id: '1', isRead: false }),
        createArticle({ id: '2', isRead: false }),
        createArticle({ id: '3', isRead: true }),
      ];

      render(
        <InsightSummary articles={articles} sources={[]} variant="source" />,
      );

      const cards = getSummaryCards();
      // Second card: Unread = 2
      expect(within(cards[1]).getByText('Unread')).toBeInTheDocument();
      expect(within(cards[1]).getByText('2')).toBeInTheDocument();
    });

    it('shows avg overall impact', () => {
      const articles = [
        createArticle({ id: '1', score: { impact: 60, relevance: 50, novelty: 50, confidence: 50 } }),
        createArticle({ id: '2', score: { impact: 80, relevance: 50, novelty: 50, confidence: 50 } }),
      ];

      render(
        <InsightSummary articles={articles} sources={[]} variant="source" />,
      );

      const cards = getSummaryCards();
      // Third card: Avg overall impact = 70
      expect(within(cards[2]).getByText('Avg overall impact')).toBeInTheDocument();
      expect(within(cards[2]).getByText('70')).toBeInTheDocument();
    });

    it('shows avg relevance to you', () => {
      const articles = [
        createArticle({ id: '1', score: { impact: 50, relevance: 65, novelty: 50, confidence: 50 } }),
        createArticle({ id: '2', score: { impact: 50, relevance: 85, novelty: 50, confidence: 50 } }),
      ];

      render(
        <InsightSummary articles={articles} sources={[]} variant="source" />,
      );

      const cards = getSummaryCards();
      // Fourth card: Avg relevance = 75
      expect(within(cards[3]).getByText('Avg relevance to you')).toBeInTheDocument();
      expect(within(cards[3]).getByText('75')).toBeInTheDocument();
    });
  });

  describe('edge cases', () => {
    it('handles empty articles array with zeros and no crash', () => {
      const { container } = render(
        <InsightSummary articles={[]} sources={[]} variant="overview" />,
      );

      expect(container.querySelector('.summary-grid')).toBeInTheDocument();

      const cards = getSummaryCards();
      // First card: Stories tracked = 0
      expect(within(cards[0]).getByText('Stories tracked')).toBeInTheDocument();
      expect(within(cards[0]).getByText('0')).toBeInTheDocument();
      // Second card: Unread = 0
      expect(within(cards[1]).getByText('Unread')).toBeInTheDocument();
      expect(within(cards[1]).getByText('0')).toBeInTheDocument();
    });

    it('handles all articles read (unread = 0)', () => {
      const articles = [
        createArticle({ id: '1', isRead: true }),
        createArticle({ id: '2', isRead: true }),
      ];

      render(
        <InsightSummary articles={articles} sources={[]} variant="overview" />,
      );

      const cards = getSummaryCards();
      // Second card: Unread = 0
      expect(within(cards[1]).getByText('0')).toBeInTheDocument();
      expect(within(cards[1]).getByText('Unread')).toBeInTheDocument();
    });

    it('average is 0 when articles array is empty', () => {
      render(
        <InsightSummary articles={[]} sources={[]} variant="overview" />,
      );

      const cards = getSummaryCards();
      // Third card: Avg overall impact = 0
      expect(within(cards[2]).getByText('Avg overall impact')).toBeInTheDocument();
      expect(within(cards[2]).getByText('0')).toBeInTheDocument();
    });
  });
});
