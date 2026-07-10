import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AppShell } from './AppShell';
import type { AuthUser } from '../../types/auth';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const mockUser: AuthUser = {
  id: 'user-1',
  email: 'alice@example.com',
  name: 'Alice Johnson',
};

function createProps(overrides: Partial<Parameters<typeof AppShell>[0]> = {}) {
  return {
    activeView: 'home' as const,
    unreadCount: 0,
    newBriefCount: 0,
    needsSources: false,
    needsLlm: false,
    user: mockUser,
    onViewChange: vi.fn(),
    onSignOut: vi.fn(),
    children: <div data-testid="child">child content</div>,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Suite
// ---------------------------------------------------------------------------

describe('AppShell', () => {
  beforeEach(() => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  });

  // -----------------------------------------------------------------------
  // Navigation
  // -----------------------------------------------------------------------

  it('renders all navigation items', () => {
    render(<AppShell {...createProps()} />);
    expect(screen.getByText('Home')).toBeInTheDocument();
    expect(screen.getByText("Today's Brief")).toBeInTheDocument();
    expect(screen.getByText("Today's Articles")).toBeInTheDocument();
    expect(screen.getByText('Article Backlog')).toBeInTheDocument();
    expect(screen.getByText('Sources')).toBeInTheDocument();
  });

  it('highlights the active view with is-active class', () => {
    const { rerender } = render(<AppShell {...createProps({ activeView: 'brief' })} />);
    expect(screen.getByText("Today's Brief").closest('button')?.className).toContain('is-active');
    expect(screen.getByText('Home').closest('button')?.className).not.toContain('is-active');

    rerender(<AppShell {...createProps({ activeView: 'home' })} />);
    expect(screen.getByText('Home').closest('button')?.className).toContain('is-active');
    expect(screen.getByText("Today's Brief").closest('button')?.className).not.toContain('is-active');
  });

  it('calls onViewChange with the correct view name when a nav item is clicked', async () => {
    const onViewChange = vi.fn();
    const user = userEvent.setup();
    render(<AppShell {...createProps({ onViewChange })} />);

    await user.click(screen.getByText('Sources'));
    expect(onViewChange).toHaveBeenCalledWith('sources');

    await user.click(screen.getByText("Today's Brief"));
    expect(onViewChange).toHaveBeenCalledWith('brief');

    await user.click(screen.getByText('Home'));
    expect(onViewChange).toHaveBeenCalledWith('home');
  });

  // -----------------------------------------------------------------------
  // Badges / indicators
  // -----------------------------------------------------------------------

  it('shows unread count badge when unreadCount > 0', () => {
    render(<AppShell {...createProps({ unreadCount: 7 })} />);
    const btn = screen.getByText("Today's Articles").closest('button')!;
    expect(btn.textContent).toContain('7');
  });

  it('does NOT show unread count badge when unreadCount is 0', () => {
    render(<AppShell {...createProps({ unreadCount: 0 })} />);
    // The only number in the button should be from the button's own text, not a badge
    const btn = screen.getByText("Today's Articles").closest('button')!;
    // The button text is "Today's Articles" with no extra digit span
    expect(btn.textContent?.trim()).toBe("Today's Articles");
  });

  it('shows "new brief" indicator when newBriefCount > 0', () => {
    render(<AppShell {...createProps({ newBriefCount: 1 })} />);
    const btn = screen.getByText("Today's Brief").closest('button')!;
    expect(btn.textContent).toContain('New');
  });

  it('does NOT show "new brief" indicator when newBriefCount is 0', () => {
    render(<AppShell {...createProps({ newBriefCount: 0 })} />);
    expect(screen.queryByText('New')).not.toBeInTheDocument();
  });

  // -----------------------------------------------------------------------
  // User / account section
  // -----------------------------------------------------------------------

  it('shows user name and email in the account section', () => {
    render(<AppShell {...createProps()} />);
    expect(screen.getByText('Alice Johnson')).toBeInTheDocument();
    expect(screen.getByText('alice@example.com')).toBeInTheDocument();
  });

  it('calls onSignOut when sign-out is clicked', async () => {
    const onSignOut = vi.fn();
    const user = userEvent.setup();
    render(<AppShell {...createProps({ onSignOut })} />);
    await user.click(screen.getByText('Sign out'));
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });

  // -----------------------------------------------------------------------
  // Brand mark & children
  // -----------------------------------------------------------------------

  it('renders the BrandMark SVG in the sidebar', () => {
    const { container } = render(<AppShell {...createProps()} />);
    const sidebar = container.querySelector('.sidebar')!;
    expect(sidebar.querySelector('svg')).toBeInTheDocument();
  });

  it('renders children inside .main-content', () => {
    render(
      <AppShell {...createProps()}>
        <div data-testid="child">hello</div>
      </AppShell>,
    );
    const child = screen.getByTestId('child');
    expect(child).toBeInTheDocument();
    expect(child.closest('.main-content')).toBeInTheDocument();
  });

  // -----------------------------------------------------------------------
  // Responsive / mobile menu
  // -----------------------------------------------------------------------

  describe('mobile menu', () => {
    it('renders a hamburger button', () => {
      render(<AppShell {...createProps()} />);
      expect(screen.getByLabelText('Open navigation menu')).toBeInTheDocument();
    });

    it('clicking the hamburger opens the menu overlay', async () => {
      const user = userEvent.setup();
      const { container } = render(<AppShell {...createProps()} />);

      const hamburger = container.querySelector('.hamburger-btn') as HTMLButtonElement;
      await user.click(hamburger);

      expect(container.querySelector('.sidebar')?.className).toContain('sidebar--open');
      // The button's aria-label changes to reflect the open state
      expect(hamburger).toHaveAttribute('aria-label', 'Close navigation menu');
    });

    it('clicking the hamburger again closes the menu', async () => {
      const user = userEvent.setup();
      const { container } = render(<AppShell {...createProps()} />);

      const hamburger = container.querySelector('.hamburger-btn') as HTMLButtonElement;

      // Open
      await user.click(hamburger);
      expect(container.querySelector('.sidebar')?.className).toContain('sidebar--open');

      // Close
      await user.click(hamburger);
      expect(container.querySelector('.sidebar')?.className).not.toContain('sidebar--open');
    });

    it('pressing Escape closes the mobile menu', async () => {
      const user = userEvent.setup();
      const { container } = render(<AppShell {...createProps()} />);

      await user.click(screen.getByLabelText('Open navigation menu'));
      expect(container.querySelector('.sidebar')?.className).toContain('sidebar--open');

      await user.keyboard('{Escape}');
      expect(container.querySelector('.sidebar')?.className).not.toContain('sidebar--open');
    });
  });
});
