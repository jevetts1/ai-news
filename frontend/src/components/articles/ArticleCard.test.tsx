import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { ArticleCard } from './ArticleCard';
import type { Article } from '../../types/news';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function createArticle(overrides: Partial<Article> = {}): Article {
  return {
    id: 'article-1',
    title: 'Test Article Title',
    summary: 'This is a test article summary.',
    sourceId: 'source-1',
    sourceName: 'Test Source',
    sourceUrl: 'https://example.com/source',
    sourceCategory: 'Technology',
    publishedAt: new Date(Date.now() - 3600000).toISOString(),
    themes: ['AI', 'Machine Learning'],
    score: { impact: 86, relevance: 94, novelty: 78, confidence: 88 },
    readingMinutes: 4,
    url: 'https://example.com/stories/test-article',
    isRead: false,
    tags: ['ai', 'tech'],
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Suite
// ---------------------------------------------------------------------------

describe('ArticleCard', () => {
  const onReadChange = vi.fn();

  beforeEach(() => {
    onReadChange.mockReset();
  });

  it('renders the article title', () => {
    render(<ArticleCard article={createArticle()} onReadChange={onReadChange} />);
    expect(screen.getByText('Test Article Title')).toBeInTheDocument();
  });

  it('renders the article summary', () => {
    render(<ArticleCard article={createArticle()} onReadChange={onReadChange} />);
    expect(screen.getByText('This is a test article summary.')).toBeInTheDocument();
  });

  it('renders reading time', () => {
    render(<ArticleCard article={createArticle({ readingMinutes: 4 })} onReadChange={onReadChange} />);
    expect(screen.getByText('4 min')).toBeInTheDocument();
  });

  it('shows data-read="true" when isRead is true', () => {
    const { container } = render(
      <ArticleCard article={createArticle({ isRead: true })} onReadChange={onReadChange} />,
    );
    const card = container.querySelector('.article-card');
    expect(card).toHaveAttribute('data-read', 'true');
  });

  it('shows data-read="false" when isRead is false', () => {
    const { container } = render(
      <ArticleCard article={createArticle({ isRead: false })} onReadChange={onReadChange} />,
    );
    const card = container.querySelector('.article-card');
    expect(card).toHaveAttribute('data-read', 'false');
  });

  it('shows source name', () => {
    render(
      <ArticleCard article={createArticle({ sourceName: 'My Test Source' })} onReadChange={onReadChange} />,
    );
    expect(screen.getByText('My Test Source')).toBeInTheDocument();
  });

  it('renders theme chips from article.themes', () => {
    render(
      <ArticleCard
        article={createArticle({ themes: ['AI', 'Security'] })}
        onReadChange={onReadChange}
      />,
    );
    expect(screen.getByText('AI')).toBeInTheDocument();
    expect(screen.getByText('Security')).toBeInTheDocument();
  });

  it('renders the Overall impact ScoreMeter label', () => {
    render(<ArticleCard article={createArticle()} onReadChange={onReadChange} />);
    expect(screen.getByText('Overall impact')).toBeInTheDocument();
  });

  it('renders the Overall impact ScoreMeter value', () => {
    render(
      <ArticleCard
        article={createArticle({ score: { impact: 75, relevance: 90, novelty: 60, confidence: 80 } })}
        onReadChange={onReadChange}
      />,
    );
    expect(screen.getByText('75')).toBeInTheDocument();
  });

  it('renders the Relevance to you ScoreMeter label', () => {
    render(<ArticleCard article={createArticle()} onReadChange={onReadChange} />);
    expect(screen.getByText('Relevance to you')).toBeInTheDocument();
  });

  it('renders the Relevance to you ScoreMeter value', () => {
    render(
      <ArticleCard
        article={createArticle({ score: { impact: 75, relevance: 90, novelty: 60, confidence: 80 } })}
        onReadChange={onReadChange}
      />,
    );
    expect(screen.getByText('90')).toBeInTheDocument();
  });

  it('calls onReadChange(articleId, true) when Mark read is clicked (unread article)', async () => {
    const user = userEvent.setup();
    render(
      <ArticleCard article={createArticle({ id: 'my-id', isRead: false })} onReadChange={onReadChange} />,
    );
    await user.click(screen.getByRole('button', { name: 'Mark read' }));
    expect(onReadChange).toHaveBeenCalledWith('my-id', true);
  });

  it('calls onReadChange(articleId, false) when Mark unread is clicked (read article)', async () => {
    const user = userEvent.setup();
    render(
      <ArticleCard article={createArticle({ id: 'my-id', isRead: true })} onReadChange={onReadChange} />,
    );
    await user.click(screen.getByRole('button', { name: 'Mark unread' }));
    expect(onReadChange).toHaveBeenCalledWith('my-id', false);
  });

  it('renders a link to article.url', () => {
    render(
      <ArticleCard
        article={createArticle({ url: 'https://example.com/my-story' })}
        onReadChange={onReadChange}
      />,
    );
    const link = screen.getByRole('link', { name: /Open story/i });
    expect(link).toHaveAttribute('href', 'https://example.com/my-story');
  });

  it('renders a relative time label', () => {
    render(<ArticleCard article={createArticle()} onReadChange={onReadChange} />);
    // The first span in the topline contains the relative time text
    const toplineSpans = document.querySelectorAll('.article-card__topline span');
    expect(toplineSpans.length).toBeGreaterThan(0);
    expect(toplineSpans[0].textContent).toBeTruthy();
  });

  it('renders source category when present', () => {
    render(
      <ArticleCard article={createArticle({ sourceCategory: 'AI Labs' })} onReadChange={onReadChange} />,
    );
    const sourceDiv = document.querySelector('.article-card__source');
    expect(sourceDiv?.textContent).toContain('AI Labs');
  });

  it('does not render extra span for source category when empty', () => {
    render(
      <ArticleCard article={createArticle({ sourceCategory: '' })} onReadChange={onReadChange} />,
    );
    const sourceDiv = document.querySelector('.article-card__source');
    // Should only have one span: the sourceName (plus an svg icon)
    const spans = sourceDiv?.querySelectorAll('span');
    expect(spans?.length).toBe(1);
  });

  it('handles empty themes array gracefully', () => {
    const { container } = render(
      <ArticleCard article={createArticle({ themes: [] })} onReadChange={onReadChange} />,
    );
    const categoriesDiv = container.querySelector('.article-card__categories');
    expect(categoriesDiv).toBeInTheDocument();
    expect(categoriesDiv?.children.length).toBe(0);
  });

  it('handles empty tags array gracefully', () => {
    const { container } = render(
      <ArticleCard article={createArticle({ tags: [] })} onReadChange={onReadChange} />,
    );
    expect(container.querySelector('.article-card')).toBeInTheDocument();
  });
});
