import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { CategorySignals } from './CategorySignals';
import type { Article } from '../../types/news';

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
    sourceCategory: 'AI labs',
    publishedAt: new Date(Date.now() - 3600000).toISOString(),
    themes: ['AI Research'],
    score: { impact: 80, relevance: 90, novelty: 70, confidence: 85 },
    readingMinutes: 4,
    url: 'https://example.com/stories/test',
    isRead: false,
    tags: ['ai'],
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Suite
// ---------------------------------------------------------------------------

describe('CategorySignals', () => {
  it('renders category headings for each matching category', () => {
    const articles = [
      createArticle({
        id: '1',
        title: 'AI Lab Breakthrough',
        sourceCategory: 'AI labs',
        themes: [],
      }),
      createArticle({
        id: '2',
        title: 'Infra Scaling Update',
        sourceCategory: 'Infrastructure watch',
        themes: [],
      }),
    ];

    render(<CategorySignals articles={articles} categories={['AI labs', 'Infrastructure watch']} />);

    expect(screen.getByText('AI labs')).toBeInTheDocument();
    expect(screen.getByText('Infrastructure watch')).toBeInTheDocument();
  });

  it('shows average impact per category', () => {
    const articles = [
      createArticle({
        id: '1',
        sourceCategory: 'AI labs',
        score: { impact: 80, relevance: 50, novelty: 50, confidence: 50 },
      }),
      createArticle({
        id: '2',
        sourceCategory: 'AI labs',
        score: { impact: 60, relevance: 50, novelty: 50, confidence: 50 },
      }),
    ];

    render(<CategorySignals articles={articles} categories={['AI labs']} />);

    expect(screen.getByText('Avg impact 70')).toBeInTheDocument();
  });

  it('shows lead story title per category', () => {
    const articles = [
      createArticle({
        id: '1',
        title: 'Lead AI Story',
        sourceCategory: 'AI labs',
        score: { impact: 90, relevance: 80, novelty: 60, confidence: 80 },
      }),
      createArticle({
        id: '2',
        title: 'Secondary AI Story',
        sourceCategory: 'AI labs',
        score: { impact: 50, relevance: 50, novelty: 50, confidence: 50 },
      }),
    ];

    render(<CategorySignals articles={articles} categories={['AI labs']} />);

    // The lead story is sorted by signal strength (impact + relevance), so the higher one should be lead
    expect(screen.getByText('Lead AI Story')).toBeInTheDocument();
    // The secondary story should be rendered as a link below
    expect(screen.getByText('Secondary AI Story')).toBeInTheDocument();
  });

  it('returns null when no articles match the specified categories', () => {
    const articles = [
      createArticle({ id: '1', sourceCategory: 'AI labs', themes: [] }),
    ];

    const { container } = render(
      <CategorySignals articles={articles} categories={['Policy watch']} />,
    );

    expect(container.firstChild).toBeNull();
  });

  it('filters by provided categories list (excludes non-matching)', () => {
    const articles = [
      createArticle({ id: '1', sourceCategory: 'AI labs', title: 'AI Story' }),
      createArticle({ id: '2', sourceCategory: 'Infrastructure watch', title: 'Infra Story' }),
    ];

    render(<CategorySignals articles={articles} categories={['AI labs']} />);

    // Only AI labs category should render
    expect(screen.getByText('AI labs')).toBeInTheDocument();
    expect(screen.getByText('AI Story')).toBeInTheDocument();
    expect(screen.queryByText('Infrastructure watch')).not.toBeInTheDocument();
    expect(screen.queryByText('Infra Story')).not.toBeInTheDocument();
  });

  it('matches articles by themes as well as sourceCategory', () => {
    const articles = [
      createArticle({
        id: '1',
        title: 'Policy Article',
        sourceCategory: 'Technology', // different from the category we're looking for
        themes: ['AI Research', 'Policy'],
      }),
    ];

    render(<CategorySignals articles={articles} categories={['Policy']} />);

    // The article matches because 'Policy' is in its themes
    expect(screen.getByText('Policy')).toBeInTheDocument();
    expect(screen.getByText('Policy Article')).toBeInTheDocument();
  });

  it('shows lead story summary', () => {
    const articles = [
      createArticle({
        id: '1',
        title: 'Lead Story Title',
        summary: 'This is the lead story summary text.',
        sourceCategory: 'AI labs',
        score: { impact: 90, relevance: 50, novelty: 50, confidence: 50 },
      }),
    ];

    render(<CategorySignals articles={articles} categories={['AI labs']} />);

    expect(screen.getByText('This is the lead story summary text.')).toBeInTheDocument();
  });

  it('shows the category signal header', () => {
    render(<CategorySignals articles={[createArticle()]} categories={['AI labs']} />);

    expect(screen.getByText('Category signals')).toBeInTheDocument();
    expect(screen.getByText('This week by category')).toBeInTheDocument();
  });

  it('renders secondary story links', () => {
    const articles = [
      createArticle({
        id: '1',
        title: 'Lead Story',
        sourceCategory: 'AI labs',
        score: { impact: 90, relevance: 50, novelty: 50, confidence: 50 },
      }),
      createArticle({
        id: '2',
        title: 'Secondary Story',
        sourceCategory: 'AI labs',
        score: { impact: 80, relevance: 50, novelty: 50, confidence: 50 },
      }),
    ];

    render(<CategorySignals articles={articles} categories={['AI labs']} />);

    // The secondary story should appear as a link
    const secondaryLink = screen.getByRole('link', { name: /Secondary Story/ });
    expect(secondaryLink).toBeInTheDocument();
  });
});
