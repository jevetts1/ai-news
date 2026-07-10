import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProfilePage } from './ProfilePage';
import type { AuthUser } from '../../types/auth';
import type { UserInterestProfile } from '../../types/preferences';
import type { LlmProviderConfig, ProfileSyncSettings } from '../../types/news';

// ---------------------------------------------------------------------------
// Mock child components so we only test ProfilePage itself
// ---------------------------------------------------------------------------

vi.mock('../customization/CustomizationPage', () => ({
  CustomizationPage: () => <div data-testid="customization-page">CustomizationPage stub</div>,
}));

vi.mock('../llm/LlmManagement', () => ({
  LlmManagement: () => <div data-testid="llm-management">LlmManagement stub</div>,
}));

vi.mock('./ProfileSettings', () => ({
  ProfileSettings: () => <div data-testid="profile-settings">ProfileSettings stub</div>,
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function createUser(overrides: Partial<AuthUser> = {}): AuthUser {
  return { id: 'user-1', email: 'test@example.com', name: 'Test User', ...overrides };
}

function createProfile(overrides: Partial<UserInterestProfile> = {}): UserInterestProfile {
  return {
    userId: 'user-1',
    interests: ['AI', 'Security'],
    sourceCategories: ['Technology'],
    interestSummary: 'AI and security topics',
    completedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

function createLlmConfig(overrides: Partial<LlmProviderConfig> = {}): LlmProviderConfig {
  return {
    id: 'llm-1',
    providerLabel: 'Test LLM',
    baseUrl: 'https://api.test.com',
    modelName: 'test-model',
    apiKeyPreview: 'sk-...abc',
    inputTokenCostPerMillion: null,
    outputTokenCostPerMillion: null,
    isActive: true,
    status: 'configured',
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

function createSyncSettings(overrides: Partial<ProfileSyncSettings> = {}): ProfileSyncSettings {
  return {
    automaticSyncEnabled: true,
    syncTime: '08:00',
    syncFrequency: 'daily',
    syncMode: 'articles',
    timezone: 'UTC',
    limitPerSource: 10,
    lastAutomaticSyncAt: null,
    nextRunAt: null,
    updatedAt: null,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Suite
// ---------------------------------------------------------------------------

describe('ProfilePage', () => {
  const defaultProps = {
    user: createUser(),
    profile: createProfile(),
    error: null,
    llmConfig: createLlmConfig(),
    llmProviders: [createLlmConfig()],
    needsLlm: false,
    syncSettings: createSyncSettings(),
    isSyncActive: false,
    syncSettingsSaveStatus: 'idle' as const,
    onSavePreferences: vi.fn(() => Promise.resolve()),
    onDirtyChange: vi.fn(),
    onBeforeTabChange: vi.fn(() => true),
    onSaveLlmConfig: vi.fn(() => Promise.resolve()),
    onSetActiveLlmProvider: vi.fn(() => Promise.resolve()),
    onUpdateLlmProvider: vi.fn(() => Promise.resolve()),
    onDeleteLlmProvider: vi.fn(() => Promise.resolve()),
    onSyncSettingsChange: vi.fn(),
    onRunSync: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  // -----------------------------------------------------------------------
  // Tab rendering
  // -----------------------------------------------------------------------

  it('renders three tab buttons: Preferences, LLM, Settings', () => {
    render(<ProfilePage {...defaultProps} />);
    expect(screen.getByRole('tab', { name: /preferences/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /llm/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /settings/i })).toBeInTheDocument();
  });

  it('default active tab is Preferences and shows CustomizationPage', () => {
    render(<ProfilePage {...defaultProps} />);
    expect(screen.getByTestId('customization-page')).toBeInTheDocument();
    expect(screen.queryByTestId('llm-management')).not.toBeInTheDocument();
    expect(screen.queryByTestId('profile-settings')).not.toBeInTheDocument();
  });

  it('clicking "LLM" tab shows LlmManagement component', async () => {
    const user = userEvent.setup();
    render(<ProfilePage {...defaultProps} />);
    await user.click(screen.getByRole('tab', { name: /llm/i }));
    expect(screen.getByTestId('llm-management')).toBeInTheDocument();
    expect(screen.queryByTestId('customization-page')).not.toBeInTheDocument();
    expect(screen.queryByTestId('profile-settings')).not.toBeInTheDocument();
  });

  it('clicking "Settings" tab shows ProfileSettings component', async () => {
    const user = userEvent.setup();
    render(<ProfilePage {...defaultProps} />);
    await user.click(screen.getByRole('tab', { name: /settings/i }));
    expect(screen.getByTestId('profile-settings')).toBeInTheDocument();
    expect(screen.queryByTestId('customization-page')).not.toBeInTheDocument();
    expect(screen.queryByTestId('llm-management')).not.toBeInTheDocument();
  });

  it('highlights the active tab with aria-selected', async () => {
    const user = userEvent.setup();
    render(<ProfilePage {...defaultProps} />);

    const preferencesTab = screen.getByRole('tab', { name: /preferences/i });
    const llmTab = screen.getByRole('tab', { name: /llm/i });
    const settingsTab = screen.getByRole('tab', { name: /settings/i });

    // Preferences is active by default
    expect(preferencesTab).toHaveAttribute('aria-selected', 'true');
    expect(llmTab).toHaveAttribute('aria-selected', 'false');
    expect(settingsTab).toHaveAttribute('aria-selected', 'false');

    await user.click(llmTab);
    expect(preferencesTab).toHaveAttribute('aria-selected', 'false');
    expect(llmTab).toHaveAttribute('aria-selected', 'true');
    expect(settingsTab).toHaveAttribute('aria-selected', 'false');

    await user.click(settingsTab);
    expect(preferencesTab).toHaveAttribute('aria-selected', 'false');
    expect(llmTab).toHaveAttribute('aria-selected', 'false');
    expect(settingsTab).toHaveAttribute('aria-selected', 'true');
  });

  it('highlights the active tab with is-active class', async () => {
    const user = userEvent.setup();
    render(<ProfilePage {...defaultProps} />);

    const preferencesTab = screen.getByRole('tab', { name: /preferences/i });
    const settingsTab = screen.getByRole('tab', { name: /settings/i });

    expect(preferencesTab).toHaveClass('is-active');
    expect(settingsTab).not.toHaveClass('is-active');

    await user.click(settingsTab);
    expect(preferencesTab).not.toHaveClass('is-active');
    expect(settingsTab).toHaveClass('is-active');
  });

  // -----------------------------------------------------------------------
  // Tab change blocked by onBeforeTabChange
  // -----------------------------------------------------------------------

  it('does not switch tab when onBeforeTabChange returns false', async () => {
    const user = userEvent.setup();
    const onBeforeTabChange = vi.fn(() => false);
    render(<ProfilePage {...defaultProps} onBeforeTabChange={onBeforeTabChange} />);

    await user.click(screen.getByRole('tab', { name: /settings/i }));
    // Preferences should still be active
    expect(screen.getByTestId('customization-page')).toBeInTheDocument();
    expect(screen.queryByTestId('profile-settings')).not.toBeInTheDocument();
  });

  // -----------------------------------------------------------------------
  // "Action required" badge on LLM tab when needsLlm is true
  // -----------------------------------------------------------------------

  it('shows "Action required" on LLM tab when needsLlm is true', () => {
    render(<ProfilePage {...defaultProps} needsLlm={true} />);
    const llmTab = screen.getByRole('tab', { name: /llm/i });
    expect(llmTab).toHaveTextContent('Action required');
  });

  it('does not show "Action required" on LLM tab when needsLlm is false', () => {
    render(<ProfilePage {...defaultProps} needsLlm={false} />);
    const llmTab = screen.getByRole('tab', { name: /llm/i });
    expect(llmTab).not.toHaveTextContent('Action required');
  });

  // -----------------------------------------------------------------------
  // Tabs have role="tablist" and proper aria-labels
  // -----------------------------------------------------------------------

  it('renders a tablist with aria-label', () => {
    render(<ProfilePage {...defaultProps} />);
    const tablist = screen.getByRole('tablist');
    expect(tablist).toHaveAttribute('aria-label', 'Profile sections');
  });
});
