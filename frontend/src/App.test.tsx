import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { App } from './App';
import type { AuthStatus, AuthUser } from './types/auth';
import type { UserInterestProfile } from './types/preferences';
import type {
  Article,
  DailyBriefing,
  FeedSyncResult,
  LlmProviderConfig,
  NewsFilters,
  ProfileSyncSettings,
  RssSource,
  SyncProgressEvent,
} from './types/news';

// ── Hoisted mutable mock return objects ──────────────────────────────────────

const authMock = vi.hoisted(() => ({
  user: null as AuthUser | null,
  status: 'loading' as AuthStatus,
  error: null as string | null,
  notice: null as string | null,
  signIn: vi.fn(),
  signUp: vi.fn(),
  signOut: vi.fn(),
}));

const interestsMock = vi.hoisted(() => ({
  profile: null as UserInterestProfile | null,
  isLoading: true,
  error: null as string | null,
  hasCompletedInterests: false,
  saveInterests: vi.fn(),
}));

const emptyLlmConfig = vi.hoisted((): LlmProviderConfig => ({
  id: '',
  providerLabel: 'Custom provider',
  baseUrl: '',
  modelName: '',
  apiKeyPreview: '',
  inputTokenCostPerMillion: null,
  outputTokenCostPerMillion: null,
  isActive: false,
  status: 'not_configured',
  updatedAt: null,
}));

const syncFeedsFn = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
const syncHeadlinesFn = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));

const newsDataMock = vi.hoisted(() => ({
  articles: [] as Article[],
  sources: [] as RssSource[],
  dailyBriefing: null as DailyBriefing | null,
  dailyBriefingFocus: 'impact' as const,
  llmConfig: { ...emptyLlmConfig },
  llmProviders: [] as LlmProviderConfig[],
  isLoading: true,
  isSyncing: false,
  isSyncingHeadlines: false,
  syncingSourceId: null as string | null,
  syncError: null as string | null,
  syncProgress: null as SyncProgressEvent | null,
  lastSyncResult: null as FeedSyncResult | null,
  lastSyncMode: null as 'articles' | 'headlines' | null,
  addSource: vi.fn(),
  toggleSource: vi.fn(),
  updateSourceCategory: vi.fn(),
  updateSource: vi.fn(),
  deleteSource: vi.fn(),
  setArticleRead: vi.fn(),
  saveLlmConfig: vi.fn(),
  setActiveLlmProvider: vi.fn(),
  updateLlmProvider: vi.fn(),
  deleteLlmProvider: vi.fn(),
  syncFeeds: syncFeedsFn,
  cancelFeedSync: vi.fn(),
  syncHeadlines: syncHeadlinesFn,
  cancelHeadlineSync: vi.fn(),
  reloadDailyBriefing: vi.fn(),
}));

const defaultFilters = vi.hoisted((): NewsFilters => ({
  query: '',
  sourceCategory: 'All',
  theme: 'All',
  readFilter: 'all',
  sortBy: 'newest',
  minimumImpact: 0,
  minimumRelevance: 0,
}));

const filterFns = vi.hoisted(() => ({
  setFilters: vi.fn(),
  resetFilters: vi.fn(),
}));

const filtersMock = vi.hoisted(() => ({
  filters: { ...defaultFilters },
  filteredArticles: [] as Article[],
  ...filterFns,
}));

const mockSyncSettings = vi.hoisted((): ProfileSyncSettings => ({
  automaticSyncEnabled: false,
  syncTime: '08:00',
  syncFrequency: 'daily',
  syncMode: 'headlines',
  timezone: 'UTC',
  limitPerSource: 10,
  lastAutomaticSyncAt: null,
  nextRunAt: null,
  updatedAt: null,
}));

const getSyncPreferencesFn = vi.hoisted(() => vi.fn().mockResolvedValue({ ...mockSyncSettings }));
const saveSyncPreferencesFn = vi.hoisted(() => vi.fn().mockResolvedValue({ ...mockSyncSettings }));

// ── Module mocks ─────────────────────────────────────────────────────────────

vi.mock('./hooks/useAuth', () => ({
  useAuth: () => ({ ...authMock }),
}));

vi.mock('./hooks/useUserInterests', () => ({
  useUserInterests: () => ({ ...interestsMock }),
}));

vi.mock('./hooks/useNewsData', () => ({
  useNewsData: () => ({ ...newsDataMock }),
}));

vi.mock('./hooks/useArticleFilters', () => ({
  useArticleFilters: () => ({ ...filtersMock }),
}));

vi.mock('./services/newsApi', () => ({
  newsApi: {
    getSyncPreferences: getSyncPreferencesFn,
    saveSyncPreferences: saveSyncPreferencesFn,
  },
}));

vi.mock('./services/supabaseClient', () => ({
  isSupabaseConfigured: false,
  supabase: null,
  backendApiUrl: null,
  callRpc: vi.fn(),
}));

// ── Helpers ──────────────────────────────────────────────────────────────────

const PSV_KEY = 'signal-desk-view-state';

const mockUser: AuthUser = { id: 'user-1', email: 'test@example.com', name: 'Test User' };

const completedProfile: UserInterestProfile = {
  userId: mockUser.id,
  interests: ['AI', 'Tech', 'Science', 'Health', 'Sports'],
  sourceCategories: ['News', 'Tech'],
  interestSummary: 'I care about tech and science.',
  completedAt: '2024-01-01T00:00:00.000Z',
  updatedAt: '2024-01-01T00:00:00.000Z',
};

function resetAllMocks() {
  authMock.status = 'loading';
  authMock.user = null;
  authMock.error = null;
  authMock.notice = null;

  interestsMock.isLoading = true;
  interestsMock.profile = null;
  interestsMock.hasCompletedInterests = false;
  interestsMock.error = null;

  newsDataMock.articles = [];
  newsDataMock.sources = [];
  newsDataMock.dailyBriefing = null;
  newsDataMock.llmConfig = { ...emptyLlmConfig };
  newsDataMock.llmProviders = [];
  newsDataMock.isLoading = true;
  newsDataMock.isSyncing = false;
  newsDataMock.isSyncingHeadlines = false;
  newsDataMock.syncingSourceId = null;
  newsDataMock.syncError = null;
  newsDataMock.syncProgress = null;
  newsDataMock.lastSyncResult = null;
  newsDataMock.lastSyncMode = null;

  filtersMock.filteredArticles = [];
  filtersMock.filters = { ...defaultFilters };

  mockSyncSettings.automaticSyncEnabled = false;
  mockSyncSettings.syncTime = '08:00';
  mockSyncSettings.syncFrequency = 'daily';
  mockSyncSettings.syncMode = 'headlines';
  mockSyncSettings.lastAutomaticSyncAt = null;

  getSyncPreferencesFn.mockResolvedValue({ ...mockSyncSettings });
  saveSyncPreferencesFn.mockResolvedValue({ ...mockSyncSettings });

  syncFeedsFn.mockResolvedValue(undefined);
  syncHeadlinesFn.mockResolvedValue(undefined);
}

function setAuthenticated(hasInterests = true) {
  authMock.status = 'authenticated';
  authMock.user = mockUser;
  interestsMock.isLoading = false;
  interestsMock.hasCompletedInterests = hasInterests;
  interestsMock.profile = hasInterests ? { ...completedProfile } : null;
  newsDataMock.isLoading = false;
}

function createArticle(overrides: Partial<Article> = {}): Article {
  return {
    id: 'article-1',
    title: 'Test Article',
    summary: 'A test article summary for testing purposes.',
    sourceId: 'source-1',
    sourceName: 'Test Source',
    sourceUrl: 'https://test.com/feed',
    sourceCategory: 'Tech',
    publishedAt: new Date().toISOString(),
    themes: ['AI'],
    score: { impact: 5, relevance: 5, novelty: 5, confidence: 5 },
    readingMinutes: 3,
    url: 'https://test.com/article-1',
    isRead: false,
    tags: ['test'],
    ...overrides,
  };
}

function createSource(overrides: Partial<RssSource> = {}): RssSource {
  return {
    id: 'source-1',
    name: 'Test Source',
    url: 'https://test.com/feed',
    categoryHint: 'Tech',
    enabled: true,
    lastSyncedAt: null,
    storyCount: 0,
    averageRelevance: 0,
    ...overrides,
  };
}

// ── Shared setup / teardown ──────────────────────────────────────────────────

beforeEach(() => {
  resetAllMocks();
  localStorage.clear();
  window.history.replaceState(null, '', window.location.href);

  // Mock window.matchMedia (used by AppShell)
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

// ── Describe: App ────────────────────────────────────────────────────────────

describe('App', () => {
  // ── Authentication gating ───────────────────────────────────────────────

  describe('authentication gating', () => {
    it('shows a loading indicator when auth status is loading', () => {
      render(<App />);
      expect(screen.getByText('Checking session')).toBeInTheDocument();
    });

    it('renders LoginScreen when unauthenticated', () => {
      authMock.status = 'unauthenticated';
      render(<App />);

      expect(screen.getByText('Sign in to your news workspace')).toBeInTheDocument();
      expect(screen.getByLabelText('Sign in')).toBeInTheDocument();
    });

    it('shows loading preferences when authenticated but interests are still loading', () => {
      authMock.status = 'authenticated';
      authMock.user = mockUser;
      interestsMock.isLoading = true;

      render(<App />);
      expect(screen.getByText('Loading preferences')).toBeInTheDocument();
    });

    it('renders InterestOnboarding when authenticated but has not completed interests', () => {
      authMock.status = 'authenticated';
      authMock.user = mockUser;
      interestsMock.isLoading = false;
      interestsMock.hasCompletedInterests = false;
      interestsMock.profile = null;

      render(<App />);

      expect(screen.getByText('Continue')).toBeInTheDocument();
    });

    it('renders the main app (AppShell) when authenticated with completed interests', () => {
      setAuthenticated(true);

      render(<App />);

      // AppShell renders a sidebar with user info
      expect(screen.getByText(mockUser.name)).toBeInTheDocument();
      expect(screen.getByText(mockUser.email)).toBeInTheDocument();
    });
  });

  // ── View routing ────────────────────────────────────────────────────────

  describe('view routing', () => {
    beforeEach(() => {
      setAuthenticated(true);
    });

    it('default view is home (renders HomeSection)', () => {
      render(<App />);

      // Home view shows the home edition (empty state when no articles)
      expect(screen.getByText('No home edition yet')).toBeInTheDocument();
    });

    it('loads persisted view from localStorage', () => {
      localStorage.setItem(PSV_KEY, JSON.stringify({ view: 'today' }));
      render(<App />);

      // "today" view renders a PageHeader with "Today's articles"
      expect(screen.getByText("Today's articles")).toBeInTheDocument();
    });

    it('renders the brief view when view is "brief"', () => {
      localStorage.setItem(PSV_KEY, JSON.stringify({ view: 'brief' }));
      render(<App />);

      // "brief" view has PageHeader with "Today's brief"
      expect(screen.getByText("Today's brief")).toBeInTheDocument();
      // HeadlinesBriefing shows empty state when no articles
      expect(screen.getByText('No brief yet')).toBeInTheDocument();
    });

    it('renders the today view with ArticleList', () => {
      localStorage.setItem(PSV_KEY, JSON.stringify({ view: 'today' }));
      render(<App />);

      // PageHeader eyebrow
      expect(screen.getByText("Today's articles")).toBeInTheDocument();
      // ArticleList with no filtered articles shows empty state
      expect(screen.getByText('No matching stories')).toBeInTheDocument();
    });

    it('renders the backlog view with ArticleList', () => {
      localStorage.setItem(PSV_KEY, JSON.stringify({ view: 'backlog' }));
      render(<App />);

      // PageHeader eyebrow
      expect(screen.getByText('Article backlog')).toBeInTheDocument();
    });

    it('renders the sources view with SourceList and AddSourceForm', () => {
      localStorage.setItem(PSV_KEY, JSON.stringify({ view: 'sources' }));
      render(<App />);

      // PageHeader eyebrow
      expect(screen.getByText('RSS source management')).toBeInTheDocument();
    });

    it('renders the profile view with PageHeader and profile text', () => {
      localStorage.setItem(PSV_KEY, JSON.stringify({ view: 'profile' }));
      render(<App />);

      // PageHeader eyebrow
      expect(screen.getByText('Profile')).toBeInTheDocument();
      // ProfilePage renders tabs (Preferences appears as both a tab button
      // and inside the CustomizationPage header — scope to the tab)
      expect(screen.getByRole('tab', { name: 'Preferences' })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: /LLM/ })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'Settings' })).toBeInTheDocument();
    });

    it('persists view to localStorage when view changes', async () => {
      // Start with no stored view (defaults to 'home')
      render(<App />);

      // Manually trigger a view change via the sidebar nav button
      const todayBtn = screen.getByText("Today's Articles");
      todayBtn.click();

      // The stored view should be updated (wait for the effect to run)
      await waitFor(() => {
        const stored = JSON.parse(localStorage.getItem(PSV_KEY) ?? '{}');
        expect(stored.view).toBe('today');
      });
    });
  });

  // ── Data flow ───────────────────────────────────────────────────────────

  describe('data flow', () => {
    beforeEach(() => {
      setAuthenticated(true);
    });

    it('passes unreadCount to AppShell', () => {
      const article = createArticle({ isRead: false, id: 'article-unread' });
      newsDataMock.articles = [article];
      // Set filteredArticles so today view doesn't show "No matching stories"
      // But unreadCount is computed from todaysArticles which need today's date
      // even for the home view — the count badge won't appear unless articles exist
      // We'll just verify AppShell receives it properly by checking the badge
      filtersMock.filteredArticles = [article];

      render(<App />);

      // The sidebar shows "Today's Articles" with an unread count badge
      // since the article is from today (publishedAt uses new Date())
      const unreadBadges = screen.getAllByText('1');
      expect(unreadBadges.length).toBeGreaterThan(0);
    });

    it('passes needsSources indicator to AppShell', () => {
      // sources array is empty by default → needsSources = true
      newsDataMock.sources = [];

      render(<App />);

      // The Sources nav button shows "Add" badge when needsSources is true
      expect(screen.getByText('Add')).toBeInTheDocument();
    });

    it('passes needsLlm indicator to AppShell when no LLM providers', () => {
      newsDataMock.llmProviders = [];
      newsDataMock.llmConfig = { ...emptyLlmConfig, status: 'not_configured' };

      render(<App />);

      // The account chip shows "Action required" when needsLlm is true
      expect(screen.getByText('Action required')).toBeInTheDocument();
    });

    it('does not show needsLlm when LLM is configured', () => {
      newsDataMock.llmProviders = [
        {
          id: 'llm-1',
          providerLabel: 'OpenAI',
          baseUrl: 'https://api.openai.com',
          modelName: 'gpt-4',
          apiKeyPreview: 'sk-***',
          inputTokenCostPerMillion: 10,
          outputTokenCostPerMillion: 30,
          isActive: true,
          status: 'configured',
          updatedAt: new Date().toISOString(),
        },
      ];
      newsDataMock.llmConfig = newsDataMock.llmProviders[0];

      render(<App />);

      expect(screen.queryByText('Action required')).not.toBeInTheDocument();
    });

    it('does not show needsSources when sources are added', () => {
      newsDataMock.sources = [createSource()];

      render(<App />);

      expect(screen.queryByText('Add')).not.toBeInTheDocument();
    });
  });

  // ── Sync orchestration ──────────────────────────────────────────────────

  describe('sync orchestration', () => {
    beforeEach(() => {
      setAuthenticated(true);
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('triggers automatic sync via setInterval when enabled', async () => {
      // Configure auto sync to be enabled and due
      mockSyncSettings.automaticSyncEnabled = true;
      mockSyncSettings.syncTime = '00:00'; // Always after preferred time
      mockSyncSettings.syncFrequency = 'hourly';
      mockSyncSettings.syncMode = 'articles'; // Use articles mode for clearer assertion
      mockSyncSettings.lastAutomaticSyncAt = null; // Never run before → should run

      getSyncPreferencesFn.mockResolvedValue({ ...mockSyncSettings });

      render(<App />);

      // Flush microtasks so getSyncPreferences resolves and sync orchestration effect runs
      await vi.advanceTimersByTimeAsync(0);

      // The initial effect should have triggered syncFeeds (since lastAutomaticSyncAt is null
      // and automatic sync is enabled and isAfterPreferredTime('00:00') is true)
      expect(syncFeedsFn).toHaveBeenCalled();
      syncFeedsFn.mockClear();

      // Flush microtasks so isAutomaticSyncRunning ref is reset to false
      await Promise.resolve();

      // Advance past the hourly cooldown (60 minutes + 1 second margin)
      await vi.advanceTimersByTimeAsync(3_661_000);

      // The interval callback should have triggered syncFeeds again
      // (provided isSyncing is false and automatic sync is still enabled)
      expect(syncFeedsFn).toHaveBeenCalled();
    });

    it('does not trigger sync when automaticSyncEnabled is false', async () => {
      mockSyncSettings.automaticSyncEnabled = false;
      getSyncPreferencesFn.mockResolvedValue({ ...mockSyncSettings });

      render(<App />);

      // Flush microtasks but no sync should fire
      await vi.advanceTimersByTimeAsync(0);

      // Sync should not have been called
      expect(syncFeedsFn).not.toHaveBeenCalled();
      expect(syncHeadlinesFn).not.toHaveBeenCalled();
    });

    it('calls syncHeadlines when syncMode is headlines', async () => {
      mockSyncSettings.automaticSyncEnabled = true;
      mockSyncSettings.syncTime = '00:00';
      mockSyncSettings.syncFrequency = 'hourly';
      mockSyncSettings.syncMode = 'headlines';
      mockSyncSettings.lastAutomaticSyncAt = null;

      getSyncPreferencesFn.mockResolvedValue({ ...mockSyncSettings });

      render(<App />);

      // Flush microtasks so sync orchestration effect runs
      await vi.advanceTimersByTimeAsync(0);

      expect(syncHeadlinesFn).toHaveBeenCalled();
    });

    it('sync action buttons are rendered in today view', () => {
      localStorage.setItem(PSV_KEY, JSON.stringify({ view: 'today' }));
      render(<App />);

      // Today view has a "Feed sync" label
      expect(screen.getByText('Feed sync')).toBeInTheDocument();
    });
  });
});
