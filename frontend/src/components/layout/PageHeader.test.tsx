import { render, screen } from '@testing-library/react';
import { PageHeader } from './PageHeader';

describe('PageHeader', () => {
  it('renders the title', () => {
    render(
      <PageHeader title="Dashboard" eyebrow="Overview" description="Your news summary" />,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument();
  });

  it('renders the eyebrow label', () => {
    render(
      <PageHeader title="Dashboard" eyebrow="Overview" description="Your news summary" />,
    );
    expect(screen.getByText('Overview')).toBeInTheDocument();
  });

  it('renders the description', () => {
    render(
      <PageHeader title="Dashboard" eyebrow="Overview" description="Your news summary" />,
    );
    expect(screen.getByText('Your news summary')).toBeInTheDocument();
  });

  it('renders optional actions slot when provided', () => {
    render(
      <PageHeader
        title="Dashboard"
        eyebrow="Overview"
        description="Your news summary"
        actions={<button>Click me</button>}
      />,
    );
    expect(screen.getByRole('button', { name: 'Click me' })).toBeInTheDocument();
    const actionsContainer = document.querySelector('.page-header__actions');
    expect(actionsContainer).toBeInTheDocument();
  });

  it('does NOT render actions slot when not provided', () => {
    render(
      <PageHeader title="Dashboard" eyebrow="Overview" description="Your news summary" />,
    );
    expect(document.querySelector('.page-header__actions')).not.toBeInTheDocument();
  });

  it('handles missing description (empty string)', () => {
    const { container } = render(
      <PageHeader title="Dashboard" eyebrow="Overview" description="" />,
    );
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(container.querySelector('header')).toBeInTheDocument();
  });
});
