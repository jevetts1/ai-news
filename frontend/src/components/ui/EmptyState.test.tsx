import { render, screen } from '@testing-library/react';
import { EmptyState } from './EmptyState';

describe('EmptyState', () => {
  it('renders the title text', () => {
    render(<EmptyState title="No results found" description="Try adjusting your filters." />);
    expect(screen.getByText('No results found')).toBeInTheDocument();
  });

  it('renders the description text', () => {
    render(<EmptyState title="No results found" description="Try adjusting your filters." />);
    expect(screen.getByText('Try adjusting your filters.')).toBeInTheDocument();
  });

  it('contains an SVG icon', () => {
    const { container } = render(
      <EmptyState title="No results found" description="Try adjusting your filters." />,
    );
    const svg = container.querySelector('svg');
    expect(svg).toBeInTheDocument();
  });

  it('renders without crashing with empty strings', () => {
    const { container } = render(<EmptyState title="" description="" />);
    expect(container.querySelector('.empty-state')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3 })).toBeInTheDocument();
  });
});
