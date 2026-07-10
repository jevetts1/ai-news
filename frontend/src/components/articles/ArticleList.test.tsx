import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { ArticleList } from './ArticleList';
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
    themes: ['AI'],
    score: { impact: 80, relevance: 90, novelty: 70, confidence: 85 },
    readingMinutes: 4,
    url: 'https://example.com/stories/test-article',
    isRead: false,
    tags: ['ai'],
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Suite
// ---------------------------------------------------------------------------

describe('ArticleList', () => {
  const onReadChange = vi.fn();

  beforeEach(() => {
    onReadChange.mockReset();
  });

  it('renders multiple ArticleCard components', () => {
    const articles = [
      createArticle({ id: '1', title: 'First Article' }),
      createArticle({ id: '2', title: 'Second Article' }),
      createArticle({ id: '3', title: 'Third Article' }),
    ];

    render(<ArticleList articles={articles} onReadChange={onReadChange} />);

    expect(screen.getByText('First Article')).toBeInTheDocument();
    expect(screen.getByText('Second Article')).toBeInTheDocument();
    expect(screen.getByText('Third Article')).toBeInTheDocument();
  });

  it('shows EmptyState when articles array is empty', () => {
    render(<ArticleList articles={[]} onReadChange={onReadChange} />);

    expect(screen.getByText('No matching stories')).toBeInTheDocument();
  });

  it('shows EmptyState correct description when empty', () => {
    render(<ArticleList articles={[]} onReadChange={onReadChange} />);

    expect(
      screen.getByText(
        'Try widening the source category, theme, score, search, or read-state filters.',
      ),
    ).toBeInTheDocument();
  });

  it('does not show EmptyState when articles are present', () => {
    render(
      <ArticleList articles={[createArticle()]} onReadChange={onReadChange} />,
    );

    expect(screen.queryByText('No matching stories')).not.toBeInTheDocument();
  });

  it('calls onReadChange when a card read button is clicked', async () => {
    const user = userEvent.setup();
    const articles = [
      createArticle({ id: 'a', title: 'Article A', isRead: false }),
      createArticle({ id: 'b', title: 'Article B', isRead: false }),
    ];

    render(<ArticleList articles={articles} onReadChange={onReadChange} />);

    // Click the first card's "Mark read" button
    const buttons = screen.getAllByRole('button', { name: 'Mark read' });
    expect(buttons).toHaveLength(2);
    await user.click(buttons[0]);

    expect(onReadChange).toHaveBeenCalledWith('a', true);
  });

  it('calls onReadChange with the correct article id from each card', async () => {
    const user = userEvent.setup();
    const articles = [
      createArticle({ id: 'x', title: 'Article X', isRead: true }),
      createArticle({ id: 'y', title: 'Article Y', isRead: false }),
    ];

    render(<ArticleList articles={articles} onReadChange={onReadChange} />);

    // First card (read) → "Mark unread"
    await user.click(screen.getByRole('button', { name: 'Mark unread' }));
    expect(onReadChange).toHaveBeenCalledWith('x', false);

    onReadChange.mockReset();

    // Second card (unread) → "Mark read"
    await user.click(screen.getByRole('button', { name: 'Mark read' }));
    expect(onReadChange).toHaveBeenCalledWith('y', true);
  });
});
