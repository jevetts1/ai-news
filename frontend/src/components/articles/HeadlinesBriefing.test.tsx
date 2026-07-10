import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { HeadlinesBriefing } from './HeadlinesBriefing';
import type { Article, DailyBriefing, DailyBriefingReference, BriefingFocus } from '../../types/news';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function minutesAgo(minutes: number): string {
  return new Date(Date.now() - minutes * 60 * 1000).toISOString();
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
    publishedAt: minutesAgo(30),
    themes: ['AI', 'Machine Learning'],
    score: { impact: 86, relevance: 94, novelty: 78, confidence: 88 },
    readingMinutes: 4,
    url: 'https://example.com/stories/test-article',
    isRead: false,
    tags: ['ai', 'tech'],
    ...overrides,
  };
}

function createReference(overrides: Partial<DailyBriefingReference> = {}): DailyBriefingReference {
  return {
    url: 'https://example.com/ref-1',
    title: 'Reference Article One',
    summary: 'Reference summary one.',
    category: 'AI Research',
    tags: ['ai', 'research'],
    scores: { impact: 88, relevance: 82 },
    why_it_matters: 'Why this reference matters.',
    what_to_watch: 'Watch for updates.',
    llm_model: 'gpt-4',
    prompt_version: '2.1',
    ...overrides,
  };
}

function createBriefing(overrides: Partial<DailyBriefing> = {}): DailyBriefing {
  return {
    date: new Date().toISOString().slice(0, 10),
    category: 'ai',
    headline: 'AI Developments Dominate This Week',
    summary: '## Overview\n\nThis is the briefing summary with key points.\n\n- Point one\n- Point two\n\nA concluding paragraph.',
    whyItMatters: 'These developments could reshape the industry landscape.\n\n- Regulatory changes ahead\n- Market shifts expected',
    whatToWatch: '## Key signals\n\n- Watch for new model releases\n- Monitor policy debates',
    articleReferences: [
      createReference({
        url: 'https://example.com/ref-1',
        title: 'Reference Article One',
        category: 'AI Research',
        scores: { impact: 88, relevance: 82 },
      }),
      createReference({
        url: 'https://example.com/ref-2',
        title: 'Reference Article Two',
        category: 'Policy',
        scores: { impact: 75, relevance: 90 },
      }),
    ],
    llmModel: 'gpt-4',
    promptVersion: '2.1',
    briefingFocus: 'impact',
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Suite
// ---------------------------------------------------------------------------

describe('HeadlinesBriefing', () => {
  const onBriefingFocusChange = vi.fn();
  const defaultArticles = [createArticle({ id: 'art-1' })];

  beforeEach(() => {
    onBriefingFocusChange.mockReset();
  });

  // -----------------------------------------------------------------------
  // Rendering with briefing
  // -----------------------------------------------------------------------

  it('renders the briefing headline', () => {
    const briefing = createBriefing({ headline: 'Breakthrough Week in AI' });
    render(
      <HeadlinesBriefing
        articles={defaultArticles}
        briefing={briefing}
        briefingFocus="impact"
        onBriefingFocusChange={onBriefingFocusChange}
      />,
    );

    expect(screen.getByText('Breakthrough Week in AI')).toBeInTheDocument();
  });

  it('renders the briefing summary text', () => {
    const briefing = createBriefing({ summary: 'This is the daily briefing summary.' });
    render(
      <HeadlinesBriefing
        articles={defaultArticles}
        briefing={briefing}
        briefingFocus="impact"
        onBriefingFocusChange={onBriefingFocusChange}
      />,
    );

    expect(screen.getByText('This is the daily briefing summary.')).toBeInTheDocument();
  });

  // -----------------------------------------------------------------------
  // "Why it matters" section
  // -----------------------------------------------------------------------

  it('renders "Why it matters" section when whyItMatters is present', () => {
    const briefing = createBriefing({
      whyItMatters: 'This matters because of regulatory shifts.',
    });
    render(
      <HeadlinesBriefing
        articles={defaultArticles}
        briefing={briefing}
        briefingFocus="impact"
        onBriefingFocusChange={onBriefingFocusChange}
      />,
    );

    expect(screen.getByText('Why it matters')).toBeInTheDocument();
    expect(screen.getByText('This matters because of regulatory shifts.')).toBeInTheDocument();
  });

  it('renders a fallback "Why it matters" when whyItMatters is null', () => {
    // Set whyItMatters to null to trigger the fallback via ??
    const briefing = createBriefing({ whyItMatters: null as unknown as string });
    render(
      <HeadlinesBriefing
        articles={defaultArticles}
        briefing={briefing}
        briefingFocus="impact"
        onBriefingFocusChange={onBriefingFocusChange}
      />,
    );

    expect(screen.getByText('Why it matters')).toBeInTheDocument();
    // The fallback text includes the average overall impact
    expect(screen.getByText(/average overall impact/i)).toBeInTheDocument();
  });

  // -----------------------------------------------------------------------
  // "What to watch" section
  // -----------------------------------------------------------------------

  it('renders "What to watch" section when whatToWatch is present', () => {
    const briefing = createBriefing({
      whatToWatch: 'Monitor these new policy developments.',
    });
    render(
      <HeadlinesBriefing
        articles={defaultArticles}
        briefing={briefing}
        briefingFocus="impact"
        onBriefingFocusChange={onBriefingFocusChange}
      />,
    );

    expect(screen.getByText('What to watch')).toBeInTheDocument();
    expect(screen.getByText('Monitor these new policy developments.')).toBeInTheDocument();
  });

  it('renders fallback reference titles in "What to watch" when whatToWatch is absent', () => {
    // Empty string is falsy, so the fallback <ul> with strongest signals is rendered
    const briefing = createBriefing({ whatToWatch: '' });
    render(
      <HeadlinesBriefing
        articles={defaultArticles}
        briefing={briefing}
        briefingFocus="impact"
        onBriefingFocusChange={onBriefingFocusChange}
      />,
    );

    const whatToWatchSection = screen.getByText('What to watch').closest('section')!;
    // Fallback: strongest signals list (first 3 references)
    expect(within(whatToWatchSection).getByText('Reference Article One')).toBeInTheDocument();
    expect(within(whatToWatchSection).getByText('Reference Article Two')).toBeInTheDocument();
  });

  // -----------------------------------------------------------------------
  // Article reference cards
  // -----------------------------------------------------------------------

  it('renders article reference cards with titles', () => {
    const briefing = createBriefing();
    render(
      <HeadlinesBriefing
        articles={defaultArticles}
        briefing={briefing}
        briefingFocus="impact"
        onBriefingFocusChange={onBriefingFocusChange}
      />,
    );

    expect(screen.getByText('Reference Article One')).toBeInTheDocument();
    expect(screen.getByText('Reference Article Two')).toBeInTheDocument();
  });

  // -----------------------------------------------------------------------
  // Briefing focus toggle
  // -----------------------------------------------------------------------

  it('shows briefing focus toggle (Impact / Relevance)', () => {
    render(
      <HeadlinesBriefing
        articles={defaultArticles}
        briefing={createBriefing()}
        briefingFocus="impact"
        onBriefingFocusChange={onBriefingFocusChange}
      />,
    );

    expect(screen.getByText('Impact')).toBeInTheDocument();
    expect(screen.getByText('Relevance')).toBeInTheDocument();
  });

  it('highlights the active focus with is-active class', () => {
    const { rerender } = render(
      <HeadlinesBriefing
        articles={defaultArticles}
        briefing={createBriefing()}
        briefingFocus="impact"
        onBriefingFocusChange={onBriefingFocusChange}
      />,
    );

    const impactBtn = screen.getByText('Impact').closest('button')!;
    expect(impactBtn.className).toContain('is-active');

    rerender(
      <HeadlinesBriefing
        articles={defaultArticles}
        briefing={createBriefing({ briefingFocus: 'relevance' })}
        briefingFocus="relevance"
        onBriefingFocusChange={onBriefingFocusChange}
      />,
    );

    const relevanceBtn = screen.getByText('Relevance').closest('button')!;
    expect(relevanceBtn.className).toContain('is-active');
  });

  it('calls onBriefingFocusChange when focus is toggled', async () => {
    const user = userEvent.setup();
    render(
      <HeadlinesBriefing
        articles={defaultArticles}
        briefing={createBriefing()}
        briefingFocus="impact"
        onBriefingFocusChange={onBriefingFocusChange}
      />,
    );

    await user.click(screen.getByText('Relevance'));
    expect(onBriefingFocusChange).toHaveBeenCalledWith('relevance');
  });

  // -----------------------------------------------------------------------
  // Score displays
  // -----------------------------------------------------------------------

  it('renders score displays (average impact, top impact, top relevance)', () => {
    const briefing = createBriefing();
    render(
      <HeadlinesBriefing
        articles={defaultArticles}
        briefing={briefing}
        briefingFocus="impact"
        onBriefingFocusChange={onBriefingFocusChange}
      />,
    );

    // Average impact: (88 + 75) / 2 = 81.5, rounded = 82
    expect(screen.getByText(/Avg overall impact/i)).toBeInTheDocument();
    expect(screen.getByText(/Top overall impact/i)).toBeInTheDocument();
    expect(screen.getByText(/Top relevance to you/i)).toBeInTheDocument();
  });

  // -----------------------------------------------------------------------
  // Markdown rendering
  // -----------------------------------------------------------------------

  it('renders markdown headings (h3 from ##)', () => {
    const briefing = createBriefing({ summary: '## Section Heading\n\nBody text follows.' });
    render(
      <HeadlinesBriefing
        articles={defaultArticles}
        briefing={briefing}
        briefingFocus="impact"
        onBriefingFocusChange={onBriefingFocusChange}
      />,
    );

    const heading = screen.getByText('Section Heading');
    expect(heading.tagName).toBe('H3');
  });

  it('renders markdown sub-headings (h4 from ###)', () => {
    const briefing = createBriefing({ summary: '### Sub Section\n\nMore details here.' });
    render(
      <HeadlinesBriefing
        articles={defaultArticles}
        briefing={briefing}
        briefingFocus="impact"
        onBriefingFocusChange={onBriefingFocusChange}
      />,
    );

    const heading = screen.getByText('Sub Section');
    expect(heading.tagName).toBe('H4');
  });

  it('renders markdown bullet lists', () => {
    const briefing = createBriefing({ summary: '- Item alpha\n- Item beta\n- Item gamma' });
    render(
      <HeadlinesBriefing
        articles={defaultArticles}
        briefing={briefing}
        briefingFocus="impact"
        onBriefingFocusChange={onBriefingFocusChange}
      />,
    );

    expect(screen.getByText('Item alpha')).toBeInTheDocument();
    expect(screen.getByText('Item beta')).toBeInTheDocument();
    expect(screen.getByText('Item gamma')).toBeInTheDocument();
  });

  it('renders markdown paragraphs', () => {
    const briefing = createBriefing({ summary: 'A plain paragraph of text.' });
    render(
      <HeadlinesBriefing
        articles={defaultArticles}
        briefing={briefing}
        briefingFocus="impact"
        onBriefingFocusChange={onBriefingFocusChange}
      />,
    );

    expect(screen.getByText('A plain paragraph of text.')).toBeInTheDocument();
  });

  // -----------------------------------------------------------------------
  // Lead story link
  // -----------------------------------------------------------------------

  it('shows a lead story link when references exist', () => {
    render(
      <HeadlinesBriefing
        articles={defaultArticles}
        briefing={createBriefing()}
        briefingFocus="impact"
        onBriefingFocusChange={onBriefingFocusChange}
      />,
    );

    const leadLink = screen.getByRole('link', { name: /Open lead story/i });
    expect(leadLink).toHaveAttribute('href', 'https://example.com/ref-1');
  });

  // -----------------------------------------------------------------------
  // Null / empty briefing
  // -----------------------------------------------------------------------

  it('handles null briefing (shows empty state)', () => {
    render(
      <HeadlinesBriefing
        articles={[]}
        briefing={null}
        briefingFocus="impact"
        onBriefingFocusChange={onBriefingFocusChange}
      />,
    );

    expect(screen.getByText('No brief yet')).toBeInTheDocument();
  });

  it('uses articles as references when briefing is null but articles exist', () => {
    render(
      <HeadlinesBriefing
        articles={[createArticle({ id: 'a1', title: 'Fallback Article' })]}
        briefing={null}
        briefingFocus="impact"
        onBriefingFocusChange={onBriefingFocusChange}
      />,
    );

    // Should render content using the article as the lead reference
    // (appears in both the reference card and the "what to watch" fallback list)
    expect(screen.getAllByText('Fallback Article').length).toBeGreaterThan(0);
    // Should auto-generate a headline
    expect(screen.getByText(/today is led by/i)).toBeInTheDocument();
    // "Open lead story" link should point to the article URL
    const leadLink = screen.getByRole('link', { name: /Open lead story/i });
    expect(leadLink).toHaveAttribute('href', 'https://example.com/stories/test-article');
  });
});
