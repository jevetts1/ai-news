import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { SyncIndicator } from './SyncIndicator';
import type { SyncProgressEvent, FeedSyncResult } from '../../types/news';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function buildSyncProgress(overrides: Partial<SyncProgressEvent> = {}): SyncProgressEvent {
  return {
    jobId: 'job-1',
    mode: 'articles',
    status: 'running',
    phase: 'fetching',
    message: 'Fetching articles…',
    current: 5,
    total: 20,
    ...overrides,
  };
}

function buildFeedSyncResult(overrides: Partial<FeedSyncResult> = {}): FeedSyncResult {
  return {
    userId: 'user-1',
    sourceCount: 5,
    discovered: 10,
    skippedDuplicates: 2,
    crawled: 8,
    parsed: 7,
    persisted: 6,
    failures: [],
    ...overrides,
  };
}

interface PropsOverrides {
  isSyncing?: boolean;
  isSyncingHeadlines?: boolean;
  syncProgress?: SyncProgressEvent | null;
  latestSourceSyncAt?: string | null;
  lastSyncResult?: FeedSyncResult | null;
  syncingSourceName?: string | null;
  onSync?: () => void;
  onCancel?: () => void;
  onDismiss?: () => void;
}

function createProps(overrides: PropsOverrides = {}) {
  return {
    isSyncing: false,
    isSyncingHeadlines: false,
    syncProgress: null,
    latestSourceSyncAt: null,
    lastSyncResult: null,
    syncingSourceName: null,
    onSync: vi.fn(),
    onCancel: vi.fn(),
    onDismiss: vi.fn(),
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Suite
// ---------------------------------------------------------------------------

describe('SyncIndicator', () => {
  // 1. Idle state
  it('renders last sync time and Sync button in idle state', async () => {
    const onSync = vi.fn();
    const user = userEvent.setup();
    render(
      <SyncIndicator {...createProps({ onSync, latestSourceSyncAt: '2024-06-15T10:30:00Z' })} />,
    );

    expect(screen.getByText('Last sync')).toBeInTheDocument();
    // formatSyncTime uses Intl.DateTimeFormat — match a date-time pattern
    expect(screen.getByText(/Jun 15, \d{1,2}:\d{2} [AP]M/)).toBeInTheDocument();
    expect(screen.getByLabelText('Sync')).toBeInTheDocument();

    await user.click(screen.getByLabelText('Sync'));
    expect(onSync).toHaveBeenCalledTimes(1);
  });

  it('shows "Never" when there is no last sync time', () => {
    render(<SyncIndicator {...createProps({ latestSourceSyncAt: null })} />);
    expect(screen.getByText('Never')).toBeInTheDocument();
  });

  // 2. Active state (collapsed)
  it('renders progress bar and percentage in active collapsed state', () => {
    const syncProgress = buildSyncProgress({ current: 5, total: 20 });
    const { container } = render(
      <SyncIndicator {...createProps({ isSyncing: true, syncProgress })} />,
    );

    // Progress bar track
    expect(container.querySelector('.sync-indicator__track')).toBeInTheDocument();
    // Percentage text
    expect(screen.getByText('25%')).toBeInTheDocument();
    // No label or cancel button
    expect(screen.queryByRole('button', { name: 'Cancel sync' })).not.toBeInTheDocument();
    expect(screen.queryByText('Syncing articles')).not.toBeInTheDocument();
  });

  // 3. Active state (expanded)
  it('expands to show label and cancel icon button when row is clicked', async () => {
    const syncProgress = buildSyncProgress();
    const user = userEvent.setup();
    const { container } = render(
      <SyncIndicator {...createProps({ isSyncing: true, syncProgress })} />,
    );

    // Click the collapsible row
    const row = container.querySelector('.sync-indicator__row') as HTMLElement;
    await user.click(row);

    // Now expanded — label and cancel icon should appear
    expect(screen.getByText('Syncing articles')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel sync' })).toBeInTheDocument();
  });

  // 4. Active state (cancel action)
  it('calls onCancel when cancel icon button is clicked', async () => {
    const onCancel = vi.fn();
    const syncProgress = buildSyncProgress();
    const user = userEvent.setup();
    const { container } = render(
      <SyncIndicator {...createProps({ isSyncing: true, syncProgress, onCancel })} />,
    );

    // Expand first
    await user.click(container.querySelector('.sync-indicator__row') as HTMLElement);
    await user.click(screen.getByRole('button', { name: 'Cancel sync' }));

    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  // 5. Active state (collapse back)
  it('collapses back to bar-only view when Chevron is clicked', async () => {
    const syncProgress = buildSyncProgress();
    const user = userEvent.setup();
    const { container } = render(
      <SyncIndicator {...createProps({ isSyncing: true, syncProgress })} />,
    );

    // Expand
    await user.click(container.querySelector('.sync-indicator__row') as HTMLElement);
    expect(screen.getByRole('button', { name: 'Cancel sync' })).toBeInTheDocument();

    // Click chevron to collapse
    const chevron = screen.getByLabelText('Collapse');
    await user.click(chevron);

    // Cancel should no longer be visible
    expect(screen.queryByRole('button', { name: 'Cancel sync' })).not.toBeInTheDocument();
  });

  // 6. Active state (per-source label)
  it('shows per-source label when syncingSourceName is set', async () => {
    const syncProgress = buildSyncProgress();
    const user = userEvent.setup();
    const { container } = render(
      <SyncIndicator
        {...createProps({
          isSyncing: true,
          syncProgress,
          syncingSourceName: 'BBC News',
        })}
      />
    );

    // Expand
    await user.click(container.querySelector('.sync-indicator__row') as HTMLElement);

    expect(screen.getByText('Syncing BBC News')).toBeInTheDocument();
  });

  // 7. Active state (headline label)
  it('shows appropriate headline phase text when isSyncingHeadlines is true', async () => {
    const syncProgress = buildSyncProgress({ phase: 'building_briefing', mode: 'headlines' });
    const user = userEvent.setup();
    const { container } = render(
      <SyncIndicator
        {...createProps({ isSyncing: true, isSyncingHeadlines: true, syncProgress })}
      />
    );

    await user.click(container.querySelector('.sync-indicator__row') as HTMLElement);
    expect(screen.getByText("Building today's brief")).toBeInTheDocument();
  });

  it('shows "Generating headlines" for other headline phases', async () => {
    const syncProgress = buildSyncProgress({ phase: 'scoring', mode: 'headlines' });
    const user = userEvent.setup();
    const { container } = render(
      <SyncIndicator
        {...createProps({ isSyncing: true, isSyncingHeadlines: true, syncProgress })}
      />
    );

    await user.click(container.querySelector('.sync-indicator__row') as HTMLElement);
    expect(screen.getByText('Generating headlines')).toBeInTheDocument();
  });

  // 8. Complete state (success)
  it('shows green checkmark collapsed and "Synced X feeds" expanded', async () => {
    const lastSyncResult = buildFeedSyncResult({ sourceCount: 5, failures: [] });
    const user = userEvent.setup();
    const { container } = render(
      <SyncIndicator {...createProps({ lastSyncResult })} />
    );

    // Collapsed: green checkmark
    const successIcon = container.querySelector('.sync-indicator__icon--success');
    expect(successIcon).toBeInTheDocument();
    expect(screen.getByLabelText('Sync succeeded')).toBeInTheDocument();

    // Expand
    await user.click(container.querySelector('.sync-indicator__row') as HTMLElement);

    expect(screen.getByText('Synced 5 feeds')).toBeInTheDocument();
    expect(screen.getByText('Dismiss')).toBeInTheDocument();
  });

  // 9. Complete state (errors)
  it('shows red badge with error count collapsed and error text expanded', async () => {
    const lastSyncResult = buildFeedSyncResult({
      sourceCount: 5,
      failures: ['err-a', 'err-b', 'err-c'],
    });
    const user = userEvent.setup();
    const { container } = render(
      <SyncIndicator {...createProps({ lastSyncResult })} />,
    );

    // Collapsed: red alert icon + count badge
    const errorIcon = container.querySelector('.sync-indicator__icon--error');
    expect(errorIcon).toBeInTheDocument();
    expect(screen.getByLabelText('3 errors')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument(); // badge count

    // Expand
    await user.click(container.querySelector('.sync-indicator__row') as HTMLElement);

    expect(screen.getByText('Synced 5 feeds, 3 errors')).toBeInTheDocument();
    expect(screen.getByText('Dismiss')).toBeInTheDocument();
  });

  // 10. Complete state (dismiss)
  it('calls onDismiss when Dismiss button is clicked', async () => {
    const onDismiss = vi.fn();
    const lastSyncResult = buildFeedSyncResult();
    const user = userEvent.setup();
    const { container } = render(
      <SyncIndicator {...createProps({ lastSyncResult, onDismiss })} />,
    );

    // Expand first
    await user.click(container.querySelector('.sync-indicator__row') as HTMLElement);

    await user.click(screen.getByText('Dismiss'));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  // 10b. Complete state (all-failed)
  it('shows red exclamation when all sources failed (persisted 0)', async () => {
    const lastSyncResult = buildFeedSyncResult({
      sourceCount: 3,
      persisted: 0,
      failures: ['error1', 'error2', 'error3'],
    });
    const user = userEvent.setup();
    const { container } = render(
      <SyncIndicator {...createProps({ lastSyncResult })} />,
    );

    // Collapsed: red alert icon but NO count badge
    const errorIcon = container.querySelector('.sync-indicator__icon--error');
    expect(errorIcon).toBeInTheDocument();
    expect(screen.getByLabelText('Sync failed — no articles persisted')).toBeInTheDocument();
    expect(container.querySelector('.sync-indicator__badge-count')).not.toBeInTheDocument();

    // Expand
    await user.click(container.querySelector('.sync-indicator__row') as HTMLElement);

    expect(screen.getByText('Sync failed — no articles persisted')).toBeInTheDocument();
    expect(screen.queryByText(/Synced \d+ feeds/)).not.toBeInTheDocument();
    expect(screen.getByText('Dismiss')).toBeInTheDocument();
  });

  // 11. Null/undefined safety
  it('handles null syncProgress and null lastSyncResult gracefully (shows idle)', () => {
    render(
      <SyncIndicator
        {...createProps({ syncProgress: null, lastSyncResult: null })}
      />,
    );

    expect(screen.getByText('Last sync')).toBeInTheDocument();
    expect(screen.getByLabelText('Sync')).toBeInTheDocument();
  });

  // 12. Percentage calculation
  it('computes and renders correct percentage width', () => {
    const syncProgress = buildSyncProgress({ current: 7, total: 10 });
    const { container } = render(
      <SyncIndicator {...createProps({ isSyncing: true, syncProgress })} />,
    );

    expect(screen.getByText('70%')).toBeInTheDocument();

    const trackFill = container.querySelector('.sync-indicator__track-fill') as HTMLElement;
    expect(trackFill.style.width).toBe('70%');
  });

  it('shows 100% when status is completed', () => {
    const syncProgress = buildSyncProgress({ status: 'completed', current: 0, total: 0 });
    const { container } = render(
      <SyncIndicator {...createProps({ isSyncing: true, syncProgress })} />,
    );

    expect(screen.getByText('100%')).toBeInTheDocument();
    const trackFill = container.querySelector('.sync-indicator__track-fill') as HTMLElement;
    expect(trackFill.style.width).toBe('100%');
  });
});
