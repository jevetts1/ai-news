import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { ArticleSortControl } from './ArticleSortControl';
import type { SortOption } from '../../types/news';

// ---------------------------------------------------------------------------
// Suite
// ---------------------------------------------------------------------------

describe('ArticleSortControl', () => {
  const onChange = vi.fn();

  beforeEach(() => {
    onChange.mockReset();
  });

  it('renders all 4 sort options', () => {
    render(<ArticleSortControl value="newest" resultCount={10} onChange={onChange} />);

    expect(screen.getByText('Impact')).toBeInTheDocument();
    expect(screen.getByText('Relevance')).toBeInTheDocument();
    expect(screen.getByText('Newest')).toBeInTheDocument();
    expect(screen.getByText('Oldest')).toBeInTheDocument();
  });

  it('highlights the currently selected sort option via data-active', () => {
    render(<ArticleSortControl value="impact" resultCount={10} onChange={onChange} />);

    const buttons = screen.getAllByRole('radio');
    const impactButton = buttons[0];
    const relevanceButton = buttons[1];

    expect(impactButton).toHaveAttribute('data-active', 'true');
    expect(relevanceButton).toHaveAttribute('data-active', 'false');
  });

  it('highlights "Relevance" when selected', () => {
    render(<ArticleSortControl value="relevance" resultCount={10} onChange={onChange} />);

    const buttons = screen.getAllByRole('radio');
    // Order: impact, relevance, newest, oldest
    expect(buttons[0]).toHaveAttribute('data-active', 'false');
    expect(buttons[1]).toHaveAttribute('data-active', 'true');
    expect(buttons[2]).toHaveAttribute('data-active', 'false');
    expect(buttons[3]).toHaveAttribute('data-active', 'false');
  });

  it('calls onChange("impact") when Impact is clicked', async () => {
    const user = userEvent.setup();
    render(<ArticleSortControl value="newest" resultCount={10} onChange={onChange} />);

    await user.click(screen.getByText('Impact'));
    expect(onChange).toHaveBeenCalledWith('impact');
  });

  it('calls onChange("newest") when Newest is clicked', async () => {
    const user = userEvent.setup();
    render(<ArticleSortControl value="impact" resultCount={10} onChange={onChange} />);

    await user.click(screen.getByText('Newest'));
    expect(onChange).toHaveBeenCalledWith('newest');
  });

  it('calls onChange("oldest") when Oldest is clicked', async () => {
    const user = userEvent.setup();
    render(<ArticleSortControl value="newest" resultCount={10} onChange={onChange} />);

    await user.click(screen.getByText('Oldest'));
    expect(onChange).toHaveBeenCalledWith('oldest');
  });

  it('calls onChange("relevance") when Relevance is clicked', async () => {
    const user = userEvent.setup();
    render(<ArticleSortControl value="newest" resultCount={10} onChange={onChange} />);

    await user.click(screen.getByText('Relevance'));
    expect(onChange).toHaveBeenCalledWith('relevance');
  });

  it('shows result count text', () => {
    render(<ArticleSortControl value="newest" resultCount={42} onChange={onChange} />);

    expect(screen.getByText('42 visible')).toBeInTheDocument();
  });

  it('shows result count of zero', () => {
    render(<ArticleSortControl value="newest" resultCount={0} onChange={onChange} />);

    expect(screen.getByText('0 visible')).toBeInTheDocument();
  });

  it('applies aria-checked to the selected option', () => {
    render(<ArticleSortControl value="oldest" resultCount={10} onChange={onChange} />);

    const buttons = screen.getAllByRole('radio');
    buttons.forEach((button, index) => {
      if (index === 3) {
        // Oldest is selected
        expect(button).toHaveAttribute('aria-checked', 'true');
      } else {
        expect(button).toHaveAttribute('aria-checked', 'false');
      }
    });
  });

  it('renders the sort feed header', () => {
    render(<ArticleSortControl value="newest" resultCount={10} onChange={onChange} />);

    expect(screen.getByText('Sort feed')).toBeInTheDocument();
  });

  it('calls onChange exactly once per click', async () => {
    const user = userEvent.setup();
    render(<ArticleSortControl value="newest" resultCount={10} onChange={onChange} />);

    await user.click(screen.getByText('Impact'));
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});
