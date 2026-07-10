import { render, screen, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { HomeSection } from './HomeSection';
import type { Article, RssSource } from '../../types/news';
import { HEADLINE_RECENCY_DAYS } from '../../utils/articleDates';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function minutesAgo(minutes: number): string {
  return new Date(Date.now() - minutes * 60 * 1000).toISOString();
}

function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}

function createArticle(overrides: Partial<Article> = {}): Article {
  return {
    id: 'article-1',
    title: 'Test Article Title',
    summary: 'This is a test article summary.',
    sourceId: 'source-1',
    sourceName: 'Test Source',
    sourceUrl: 'https://example.com/source',
    sourceCategory: 'Technology',
    publishedAt: hoursAgo(1),
    themes: ['AI', 'Machine Learning'],
    score: { impact: 86, relevance: 94, novelty: 78, confidence: 88 },
    readingMinutes: 4,
    url: 'https://example.com/stories/test-article',
    isRead: false,
    tags: ['ai', 'tech'],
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
    lastSyncedAt: hoursAgo(1),
    storyCount: 10,
    averageRelevance: 75,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Default data set (enough articles to populate all sections)
// ---------------------------------------------------------------------------

const defaultHeadlines: Article[] = [
  createArticle({
    id: 'hl-1',
    title: 'Lead Story Headline',
    summary: 'The lead story summary',
    publishedAt: hoursAgo(1),
    themes: ['AI'],
    score: { impact: 92, relevance: 88, novelty: 80, confidence: 95 },
  }),
  createArticle({
    id: 'hl-2',
    title: 'Second Top Headline',
    summary: 'Second headline summary',
    publishedAt: hoursAgo(2),
    themes: ['Security'],
    sourceCategory: 'Security watch',
    score: { impact: 85, relevance: 75, novelty: 70, confidence: 80 },
  }),
  createArticle({
    id: 'hl-3',
    title: 'Third Top Headline',
    summary: 'Third headline summary',
    publishedAt: hoursAgo(3),
    themes: ['Markets'],
    score: { impact: 78, relevance: 80, novelty: 65, confidence: 85 },
  }),
  createArticle({
    id: 'hl-4',
    title: 'Fourth Top Headline',
    summary: 'Fourth headline summary',
    publishedAt: hoursAgo(4),
    themes: ['Policy'],
    score: { impact: 72, relevance: 70, novelty: 60, confidence: 75 },
  }),
  createArticle({
    id: 'hl-5',
    title: 'Fifth Top Headline',
    summary: 'Fifth headline summary',
    publishedAt: hoursAgo(5),
    themes: ['Product'],
    score: { impact: 68, relevance: 65, novelty: 55, confidence: 70 },
  }),
  createArticle({
    id: 'hl-6',
    title: 'Sixth Top Headline (beyond the slice)',
    summary: 'Sixth headline summary',
    publishedAt: hoursAgo(6),
    themes: ['Infrastructure'],
    score: { impact: 60, relevance: 60, novelty: 50, confidence: 65 },
  }),
];

const defaultArticles: Article[] = [
  createArticle({
    id: 'art-a',
    title: 'Recent Article A',
    summary: 'Summary A',
    publishedAt: minutesAgo(10),
    themes: ['AI', 'Research'],
    sourceCategory: 'AI labs',
    score: { impact: 80, relevance: 90, novelty: 75, confidence: 85 },
  }),
  createArticle({
    id: 'art-b',
    title: 'Recent Article B',
    summary: 'Summary B',
    publishedAt: minutesAgo(20),
    themes: ['Security'],
    score: { impact: 88, relevance: 72, novelty: 68, confidence: 82 },
  }),
  createArticle({
    id: 'art-c',
    title: 'Recent Article C',
    summary: 'Summary C',
    publishedAt: minutesAgo(30),
    themes: ['Infrastructure', 'Markets'],
    score: { impact: 65, relevance: 85, novelty: 60, confidence: 78 },
  }),
  createArticle({
    id: 'art-d',
    title: 'Recent Article D',
    summary: 'Summary D',
    publishedAt: minutesAgo(40),
    themes: ['Policy', 'Governance'],
    score: { impact: 74, relevance: 68, novelty: 62, confidence: 71 },
  }),
  createArticle({
    id: 'art-e',
    title: 'Recent Article E',
    summary: 'Summary E',
    publishedAt: minutesAgo(50),
    themes: ['AI', 'Research'],
    score: { impact: 70, relevance: 80, novelty: 66, confidence: 77 },
  }),
  createArticle({
    id: 'art-f',
    title: 'Recent Article F',
    summary: 'Summary F',
    publishedAt: hoursAgo(2),
    themes: ['Security'],
    score: { impact: 82, relevance: 74, novelty: 69, confidence: 81 },
  }),
];

const defaultSources: RssSource[] = [
  createSource({ id: 's1', name: 'Source One', categoryHint: 'AI labs' }),
  createSource({ id: 's2', name: 'Source Two', categoryHint: 'Security watch' }),
  createSource({ id: 's3', name: 'Source Three', categoryHint: 'Policy watch' }),
];

const defaultTodaysArticles: Article[] = [
  createArticle({
    id: 'today-1',
    title: 'Today Article 1',
    publishedAt: minutesAgo(5),
    isRead: false,
  }),
  createArticle({
    id: 'today-2',
    title: 'Today Article 2',
    publishedAt: minutesAgo(15),
    isRead: true,
  }),
  createArticle({
    id: 'today-3',
    title: 'Today Article 3',
    publishedAt: minutesAgo(25),
    isRead: false,
  }),
];

// ---------------------------------------------------------------------------
// Suite
// ---------------------------------------------------------------------------

describe('HomeSection', () => {
  // -----------------------------------------------------------------------
  // Masthead
  // -----------------------------------------------------------------------

  it('renders a masthead with the current date', () => {
    const today = new Intl.DateTimeFormat('en', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    }).format(new Date());

    render(
      <HomeSection
        articles={defaultArticles}
        headlineArticles={defaultHeadlines}
        todaysArticles={defaultTodaysArticles}
        sources={defaultSources}
        latestSourceSyncAt={null}
      />,
    );

    expect(screen.getByText('Signal Desk')).toBeInTheDocument();
    expect(screen.getByText('Home')).toBeInTheDocument();
    expect(screen.getByText(today)).toBeInTheDocument();
  });

  it('shows source count stat', () => {
    render(
      <HomeSection
        articles={defaultArticles}
        headlineArticles={defaultHeadlines}
        todaysArticles={defaultTodaysArticles}
        sources={defaultSources}
        latestSourceSyncAt={null}
      />,
    );

    const statsDl = screen.getByLabelText('Home status');
    expect(within(statsDl).getByText('Sources')).toBeInTheDocument();
    expect(within(statsDl).getByText('3')).toBeInTheDocument();
  });

  it('shows unread today count stat', () => {
    render(
      <HomeSection
        articles={defaultArticles}
        headlineArticles={defaultHeadlines}
        todaysArticles={defaultTodaysArticles}
        sources={defaultSources}
        latestSourceSyncAt={null}
      />,
    );

    const statsDl = screen.getByLabelText('Home status');
    expect(within(statsDl).getByText('Unread today')).toBeInTheDocument();
    expect(within(statsDl).getByText('2')).toBeInTheDocument();
  });

  // -----------------------------------------------------------------------
  // Lead story
  // -----------------------------------------------------------------------

  it('shows a lead story card (top headline) when articles exist', () => {
    render(
      <HomeSection
        articles={defaultArticles}
        headlineArticles={defaultHeadlines}
        todaysArticles={defaultTodaysArticles}
        sources={defaultSources}
        latestSourceSyncAt={null}
      />,
    );

    expect(screen.getByText('Lead Story Headline')).toBeInTheDocument();
    expect(screen.getByText('The lead story summary')).toBeInTheDocument();
    expect(screen.getByText('Top headline today')).toBeInTheDocument();
  });

  it('shows EmptyState when no lead story / no articles', () => {
    render(
      <HomeSection
        articles={[]}
        headlineArticles={[]}
        todaysArticles={[]}
        sources={[]}
        latestSourceSyncAt={null}
      />,
    );

    expect(screen.getByText('No home edition yet')).toBeInTheDocument();
    expect(screen.queryByText('Top headline today')).not.toBeInTheDocument();
  });

  // -----------------------------------------------------------------------
  // Latest feed
  // -----------------------------------------------------------------------

  it('renders a "latest feed" section with recent article titles', () => {
    render(
      <HomeSection
        articles={defaultArticles}
        headlineArticles={defaultHeadlines}
        todaysArticles={defaultTodaysArticles}
        sources={defaultSources}
        latestSourceSyncAt={null}
      />,
    );

    expect(screen.getByText('Latest feed')).toBeInTheDocument();
    // The latest feed is an <ol>; titles may appear elsewhere (lead story, etc.)
    // so use getAllByText and verify at least one is inside the feed <ol>
    const feedOl = document.querySelector('.home-latest-feed ol')!;
    expect(feedOl.textContent).toContain('Recent Article A');
    expect(feedOl.textContent).toContain('Recent Article B');
  });

  // -----------------------------------------------------------------------
  // Top headlines grid
  // -----------------------------------------------------------------------

  it('renders a top-headlines grid (stories 2–5 from headlineArticles)', () => {
    render(
      <HomeSection
        articles={defaultArticles}
        headlineArticles={defaultHeadlines}
        todaysArticles={defaultTodaysArticles}
        sources={defaultSources}
        latestSourceSyncAt={null}
      />,
    );

    expect(screen.getByText('Top headlines')).toBeInTheDocument();
    expect(screen.getByText('Stories setting the pace')).toBeInTheDocument();
    // Second top headline should be present
    expect(screen.getByText('Second Top Headline')).toBeInTheDocument();
    expect(screen.getByText('Third Top Headline')).toBeInTheDocument();
    expect(screen.getByText('Fourth Top Headline')).toBeInTheDocument();
    // Headline beyond the slice of 4 should not appear
    expect(screen.queryByText('Sixth Top Headline (beyond the slice)')).not.toBeInTheDocument();
  });

  // -----------------------------------------------------------------------
  // Relevance to you
  // -----------------------------------------------------------------------

  it('renders a "relevance to you" compact list', () => {
    render(
      <HomeSection
        articles={defaultArticles}
        headlineArticles={defaultHeadlines}
        todaysArticles={defaultTodaysArticles}
        sources={defaultSources}
        latestSourceSyncAt={null}
      />,
    );

    expect(screen.getByText('Relevance to you')).toBeInTheDocument();
    expect(screen.getByText('Closest to your interests')).toBeInTheDocument();
  });

  // -----------------------------------------------------------------------
  // Impact watch
  // -----------------------------------------------------------------------

  it('renders an "impact watch" list', () => {
    render(
      <HomeSection
        articles={defaultArticles}
        headlineArticles={defaultHeadlines}
        todaysArticles={defaultTodaysArticles}
        sources={defaultSources}
        latestSourceSyncAt={null}
      />,
    );

    expect(screen.getByText('Impact watch')).toBeInTheDocument();
    expect(screen.getByText('High-consequence reads')).toBeInTheDocument();
  });

  // -----------------------------------------------------------------------
  // Theme signals
  // -----------------------------------------------------------------------

  it('renders "theme signals" section when themes can be derived', () => {
    render(
      <HomeSection
        articles={defaultArticles}
        headlineArticles={defaultHeadlines}
        todaysArticles={defaultTodaysArticles}
        sources={defaultSources}
        latestSourceSyncAt={null}
      />,
    );

    expect(screen.getByText('Theme signals')).toBeInTheDocument();
    expect(screen.getByText('Patterns across the desk')).toBeInTheDocument();
    // Scoped queries within the theme signals section
    const themeSection = screen.getByLabelText('Theme signals');
    expect(themeSection.textContent).toContain('AI');
    expect(themeSection.textContent).toContain('Security');
  });

  // -----------------------------------------------------------------------
  // Last sync time
  // -----------------------------------------------------------------------

  it('shows "Not yet" when latestSourceSyncAt is null', () => {
    render(
      <HomeSection
        articles={defaultArticles}
        headlineArticles={defaultHeadlines}
        todaysArticles={defaultTodaysArticles}
        sources={defaultSources}
        latestSourceSyncAt={null}
      />,
    );

    expect(screen.getByText('Not yet')).toBeInTheDocument();
  });

  it('shows formatted sync time when latestSourceSyncAt is provided', () => {
    const syncTime = new Date().toISOString();
    render(
      <HomeSection
        articles={defaultArticles}
        headlineArticles={defaultHeadlines}
        todaysArticles={defaultTodaysArticles}
        sources={defaultSources}
        latestSourceSyncAt={syncTime}
      />,
    );

    // We can't test the exact formatted string, but we know the label exists
    expect(screen.getByText('Last sync')).toBeInTheDocument();
    // The formatted time should be rendered somewhere
    const statDl = document.querySelector('.home-masthead__stats');
    expect(statDl?.textContent).toContain('Last sync');
    expect(screen.queryByText('Not yet')).not.toBeInTheDocument();
  });
});
