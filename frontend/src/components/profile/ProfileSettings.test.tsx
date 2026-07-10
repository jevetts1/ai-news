import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProfileSettings } from './ProfileSettings';
import type { AuthUser } from '../../types/auth';
import type { ProfileSyncSettings } from '../../types/news';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function createUser(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: 'user-1',
    email: 'test@example.com',
    name: 'Test User',
    ...overrides,
  };
}

function createSyncSettings(
  overrides: Partial<ProfileSyncSettings> = {},
): ProfileSyncSettings {
  return {
    automaticSyncEnabled: true,
    syncTime: '08:00',
    syncFrequency: 'daily',
    syncMode: 'articles',
    timezone: 'America/New_York',
    limitPerSource: 10,
    lastAutomaticSyncAt: new Date('2025-01-14T08:00:00Z').toISOString(),
    nextRunAt: new Date('2025-01-16T08:00:00Z').toISOString(),
    updatedAt: new Date('2025-01-15T10:00:00Z').toISOString(),
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Suite
// ---------------------------------------------------------------------------

describe('ProfileSettings', () => {
  const onSettingsChange = vi.fn();
  const onRunSync = vi.fn();

  const defaultProps = {
    user: createUser(),
    settings: createSyncSettings(),
    isSyncActive: false,
    saveStatus: 'idle' as const,
    onSettingsChange,
    onRunSync,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  // -----------------------------------------------------------------------
  // User info
  // -----------------------------------------------------------------------

  it('renders user display name', () => {
    render(<ProfileSettings {...defaultProps} user={createUser({ name: 'Jane Doe' })} />);
    expect(screen.getByText('Jane Doe')).toBeInTheDocument();
  });

  it('renders user email', () => {
    render(<ProfileSettings {...defaultProps} user={createUser({ email: 'jane@example.com' })} />);
    expect(screen.getByText('jane@example.com')).toBeInTheDocument();
  });

  it('renders account ID', () => {
    render(<ProfileSettings {...defaultProps} user={createUser({ id: 'user-abc' })} />);
    expect(screen.getByText('user-abc')).toBeInTheDocument();
  });

  // -----------------------------------------------------------------------
  // Automatic sync toggle
  // -----------------------------------------------------------------------

  it('shows automatic sync enable/disable toggle', () => {
    render(<ProfileSettings {...defaultProps} />);
    const toggle = screen.getByRole('checkbox');
    expect(toggle).toBeInTheDocument();
    expect(toggle).toBeChecked();
  });

  it('shows "On" text when sync is enabled', () => {
    render(<ProfileSettings {...defaultProps} />);
    expect(screen.getByText('On')).toBeInTheDocument();
  });

  it('shows "Off" text when sync is disabled', () => {
    render(
      <ProfileSettings
        {...defaultProps}
        settings={createSyncSettings({ automaticSyncEnabled: false })}
      />,
    );
    expect(screen.getByText('Off')).toBeInTheDocument();
  });

  it('calls onSettingsChange with automaticSyncEnabled false when toggle is clicked off', async () => {
    const user = userEvent.setup();
    render(<ProfileSettings {...defaultProps} />);
    await user.click(screen.getByRole('checkbox'));
    expect(onSettingsChange).toHaveBeenCalledWith(
      expect.objectContaining({ automaticSyncEnabled: false }),
    );
  });

  // -----------------------------------------------------------------------
  // Sync mode select
  // -----------------------------------------------------------------------

  it('shows sync mode select with "Feed sync" and "Briefing sync" options', () => {
    render(<ProfileSettings {...defaultProps} />);
    const syncModeSelect = screen.getByRole('combobox', { name: /sync type/i });
    expect(syncModeSelect).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Feed sync' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Briefing sync' })).toBeInTheDocument();
  });

  it('calls onSettingsChange when sync mode is changed', async () => {
    const user = userEvent.setup();
    render(<ProfileSettings {...defaultProps} />);
    await user.selectOptions(screen.getByRole('combobox', { name: /sync type/i }), 'headlines');
    expect(onSettingsChange).toHaveBeenCalledWith(
      expect.objectContaining({ syncMode: 'headlines' }),
    );
  });

  // -----------------------------------------------------------------------
  // Sync frequency select
  // -----------------------------------------------------------------------

  it('shows sync frequency select with all frequency options', () => {
    render(<ProfileSettings {...defaultProps} />);
    const freqSelect = screen.getByRole('combobox', { name: /frequency/i });
    expect(freqSelect).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Hourly' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Every 6 hours' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Daily' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Weekdays' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Weekly' })).toBeInTheDocument();
  });

  it('calls onSettingsChange when frequency is changed', async () => {
    const user = userEvent.setup();
    render(<ProfileSettings {...defaultProps} />);
    await user.selectOptions(screen.getByRole('combobox', { name: /frequency/i }), 'weekly');
    expect(onSettingsChange).toHaveBeenCalledWith(
      expect.objectContaining({ syncFrequency: 'weekly' }),
    );
  });

  // -----------------------------------------------------------------------
  // Preferred time input
  // -----------------------------------------------------------------------

  it('shows preferred time input', () => {
    render(<ProfileSettings {...defaultProps} />);
    const timeInput = screen.getByDisplayValue('08:00');
    expect(timeInput).toBeInTheDocument();
    expect(timeInput).toHaveAttribute('type', 'time');
  });

  it('calls onSettingsChange when time is changed', async () => {
    render(<ProfileSettings {...defaultProps} />);
    const timeInput = screen.getByDisplayValue('08:00');
    fireEvent.change(timeInput, { target: { value: '14:30' } });
    expect(onSettingsChange).toHaveBeenCalledWith(
      expect.objectContaining({ syncTime: '14:30' }),
    );
  });

  // -----------------------------------------------------------------------
  // Timezone input
  // -----------------------------------------------------------------------

  it('shows timezone input with current value', () => {
    render(<ProfileSettings {...defaultProps} />);
    const tzInput = screen.getByDisplayValue('America/New_York');
    expect(tzInput).toBeInTheDocument();
  });

  it('calls onSettingsChange when timezone is changed', async () => {
    render(<ProfileSettings {...defaultProps} />);
    const tzInput = screen.getByDisplayValue('America/New_York');
    fireEvent.change(tzInput, { target: { value: 'Europe/London' } });
    expect(onSettingsChange).toHaveBeenCalledWith(
      expect.objectContaining({ timezone: 'Europe/London' }),
    );
  });

  it('defaults timezone to UTC when input is cleared to empty', async () => {
    render(<ProfileSettings {...defaultProps} />);
    const tzInput = screen.getByDisplayValue('America/New_York');
    fireEvent.change(tzInput, { target: { value: '' } });
    // Triggers on change with trimmed value; empty string becomes 'UTC'
    expect(onSettingsChange).toHaveBeenCalledWith(
      expect.objectContaining({ timezone: 'UTC' }),
    );
  });

  // -----------------------------------------------------------------------
  // Schedule summary
  // -----------------------------------------------------------------------

  it('shows schedule summary when sync is enabled', () => {
    render(<ProfileSettings {...defaultProps} />);
    expect(screen.getByText('Daily at 08:00')).toBeInTheDocument();
  });

  it('shows "Automatic syncing is paused" when sync is disabled', () => {
    render(
      <ProfileSettings
        {...defaultProps}
        settings={createSyncSettings({ automaticSyncEnabled: false })}
      />,
    );
    expect(screen.getByText('Automatic syncing is paused')).toBeInTheDocument();
  });

  it('shows last automatic sync time when available', () => {
    render(<ProfileSettings {...defaultProps} />);
    expect(screen.getByText(/last automatic sync/i)).toBeInTheDocument();
  });

  it('shows next run time when last sync is absent but next run is present', () => {
    render(
      <ProfileSettings
        {...defaultProps}
        settings={createSyncSettings({
          lastAutomaticSyncAt: null,
          nextRunAt: new Date('2025-01-16T08:00:00Z').toISOString(),
        })}
      />,
    );
    expect(screen.getByText(/next automatic sync/i)).toBeInTheDocument();
  });

  it('shows "No automatic sync has run yet" when both last and next are null', () => {
    render(
      <ProfileSettings
        {...defaultProps}
        settings={createSyncSettings({
          lastAutomaticSyncAt: null,
          nextRunAt: null,
        })}
      />,
    );
    expect(screen.getByText('No automatic sync has run yet')).toBeInTheDocument();
  });

  // -----------------------------------------------------------------------
  // "Run now" button
  // -----------------------------------------------------------------------

  it('shows "Run now" button', () => {
    render(<ProfileSettings {...defaultProps} />);
    expect(screen.getByRole('button', { name: /run now/i })).toBeInTheDocument();
  });

  it('calls onRunSync with current syncMode when "Run now" is clicked', async () => {
    const user = userEvent.setup();
    render(<ProfileSettings {...defaultProps} />);
    await user.click(screen.getByRole('button', { name: /run now/i }));
    expect(onRunSync).toHaveBeenCalledWith('articles');
  });

  it('shows "Syncing" and disables button when isSyncActive is true', () => {
    render(<ProfileSettings {...defaultProps} isSyncActive={true} />);
    const syncButton = screen.getByRole('button', { name: /syncing/i });
    expect(syncButton).toBeDisabled();
  });

  // -----------------------------------------------------------------------
  // Changing settings calls onSettingsChange
  // -----------------------------------------------------------------------

  it('calls onSettingsChange when changing sync type', async () => {
    const user = userEvent.setup();
    render(<ProfileSettings {...defaultProps} />);
    await user.selectOptions(screen.getByRole('combobox', { name: /sync type/i }), 'headlines');
    expect(onSettingsChange).toHaveBeenCalledWith(
      expect.objectContaining({ syncMode: 'headlines' }),
    );
  });

  it('calls onSettingsChange when changing frequency', async () => {
    const user = userEvent.setup();
    render(<ProfileSettings {...defaultProps} />);
    await user.selectOptions(screen.getByRole('combobox', { name: /frequency/i }), 'weekly');
    expect(onSettingsChange).toHaveBeenCalledWith(
      expect.objectContaining({ syncFrequency: 'weekly' }),
    );
  });

  // -----------------------------------------------------------------------
  // Save status indicator
  // -----------------------------------------------------------------------

  it('shows "Saving sync settings" when saveStatus is "saving"', () => {
    render(<ProfileSettings {...defaultProps} saveStatus="saving" />);
    expect(screen.getByText('Saving sync settings')).toBeInTheDocument();
  });

  it('shows "Sync settings saved" when saveStatus is "saved"', () => {
    render(<ProfileSettings {...defaultProps} saveStatus="saved" />);
    expect(screen.getByText(/sync settings saved/i)).toBeInTheDocument();
  });

  it('shows "Sync settings could not be saved" when saveStatus is "error"', () => {
    render(<ProfileSettings {...defaultProps} saveStatus="error" />);
    expect(screen.getByText('Sync settings could not be saved')).toBeInTheDocument();
  });

  it('shows saved time when saveStatus is idle and updatedAt is set', () => {
    const updatedAt = new Date('2025-01-15T10:00:00Z').toISOString();
    render(
      <ProfileSettings
        {...defaultProps}
        settings={createSyncSettings({ updatedAt })}
        saveStatus="idle"
      />,
    );
    expect(screen.getByText(/sync settings saved/i)).toBeInTheDocument();
  });

  it('shows "Changes save automatically" when saveStatus is idle and updatedAt is null', () => {
    render(
      <ProfileSettings
        {...defaultProps}
        settings={createSyncSettings({ updatedAt: null })}
        saveStatus="idle"
      />,
    );
    expect(screen.getByText('Changes save automatically')).toBeInTheDocument();
  });

  // -----------------------------------------------------------------------
  // Syncing indicator
  // -----------------------------------------------------------------------

  it('disables "Run now" button when isSyncActive is true', () => {
    render(<ProfileSettings {...defaultProps} isSyncActive={true} />);
    expect(screen.getByRole('button', { name: /syncing/i })).toBeDisabled();
  });
});
