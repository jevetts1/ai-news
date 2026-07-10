import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useNewsData } from './useNewsData';
import type {
  Article,
  RssSource,
  LlmProviderConfig,
  LlmProviderInput,
  LlmProviderUpdateInput,
  NewSourceInput,
  FeedSyncResult,
  HeadlineSyncResult,
  DailyBriefing,
  SyncProgressEvent,
} from '../types/news';

// ── Mock newsApi via vi.mock hoisting ──────────────────────────────────────────
// All mock functions are created inside vi.hoisted so they are available
// both in the vi.mock factory AND inside individual test bodies.

const defaultArticle: Article = {
  id: 'article-1',
  title: 'Test Article',
  summary: 'A test article summary that is long enough',
  sourceId: 'source-1',
  sourceName: 'Test Source',
  sourceUrl: 'https://example.com/rss',
  sourceCategory: 'Testing',
  publishedAt: new Date().toISOString(),
  themes: ['AI'],
  score: { impact: 80, relevance: 90, novelty: 70, confidence: 85 },
  readingMinutes: 3,
  url: 'https://example.com/article-1',
  isRead: false,
  tags: ['test'],
};

const defaultSource: RssSource = {
  id: 'source-1',
  name: 'Test Source',
  url: 'https://example.com/rss',
  categoryHint: 'Testing',
  enabled: true,
  lastSyncedAt: new Date().toISOString(),
  storyCount: 5,
  averageRelevance: 85,
};

const defaultLlmConfig: LlmProviderConfig = {
  id: 'llm-1',
  providerLabel: 'Test Provider',
  baseUrl: 'https://api.test.com/v1',
  modelName: 'test-model',
  apiKeyPreview: 'test••••key',
  inputTokenCostPerMillion: 5,
  outputTokenCostPerMillion: 15,
  isActive: true,
  status: 'configured',
  updatedAt: new Date().toISOString(),
};

const defaultLlmProviders: LlmProviderConfig[] = [
  defaultLlmConfig,
  {
    id: 'llm-2',
    providerLabel: 'Second Provider',
    baseUrl: 'https://api.second.com/v1',
    modelName: 'second-model',
    apiKeyPreview: 'sec••••key',
    inputTokenCostPerMillion: null,
    outputTokenCostPerMillion: null,
    isActive: false,
    status: 'configured',
    updatedAt: new Date().toISOString(),
  },
];

const defaultFeedSyncResult: FeedSyncResult = {
  userId: 'user-1',
  sourceCount: 2,
  discovered: 10,
  skippedDuplicates: 3,
  crawled: 7,
  parsed: 6,
  persisted: 5,
  failures: [],
};

const defaultHeadlineSyncResult: HeadlineSyncResult = {
  userId: 'user-1',
  feedSync: defaultFeedSyncResult,
  briefing: null,
  failures: [],
};

const defaultBriefing: DailyBriefing = {
  date: new Date().toISOString().slice(0, 10),
  category: 'ai-research',
  headline: 'Test Briefing Headline',
  summary: 'Test briefing summary.',
  whyItMatters: 'Test why it matters.',
  whatToWatch: 'Test what to watch.',
  articleReferences: [],
  llmModel: 'test-model',
  promptVersion: '1.0',
  briefingFocus: 'impact',
};

const { mockNewsApi } = vi.hoisted(() => {
  const getArticles = vi.fn();
  const getSources = vi.fn();
  const getLlmConfig = vi.fn();
  const getLlmProviders = vi.fn();
  const getDailyBriefing = vi.fn();
  const addSource = vi.fn();
  const toggleSource = vi.fn();
  const updateSourceCategory = vi.fn();
  const updateSource = vi.fn();
  const deleteSource = vi.fn();
  const markArticleRead = vi.fn();
  const saveLlmConfig = vi.fn();
  const setActiveLlmProvider = vi.fn();
  const updateLlmProvider = vi.fn();
  const deleteLlmProvider = vi.fn();
  const syncFeeds = vi.fn();
  const syncHeadlines = vi.fn();
  const getActiveSyncJob = vi.fn();
  const resumeSyncJob = vi.fn();
  const getSyncPreferences = vi.fn();
  const saveSyncPreferences = vi.fn();

  return {
    mockNewsApi: {
      getArticles,
      getSources,
      getLlmConfig,
      getLlmProviders,
      getDailyBriefing,
      addSource,
      toggleSource,
      updateSourceCategory,
      updateSource,
      deleteSource,
      markArticleRead,
      saveLlmConfig,
      setActiveLlmProvider,
      updateLlmProvider,
      deleteLlmProvider,
      syncFeeds,
      syncHeadlines,
      getActiveSyncJob,
      resumeSyncJob,
      getSyncPreferences,
      saveSyncPreferences,
    },
  };
});

vi.mock('../services/newsApi', () => ({
  newsApi: mockNewsApi,
}));

// ── Helpers ────────────────────────────────────────────────────────────────────

/** Reset all mocks and set default successful return values. */
function resetMocksWithDefaults() {
  vi.clearAllMocks();
  mockNewsApi.getArticles.mockResolvedValue([{ ...defaultArticle }]);
  mockNewsApi.getSources.mockResolvedValue([{ ...defaultSource }]);
  mockNewsApi.getLlmConfig.mockResolvedValue({ ...defaultLlmConfig });
  mockNewsApi.getLlmProviders.mockResolvedValue([...defaultLlmProviders]);
  mockNewsApi.getDailyBriefing.mockResolvedValue(null);
  mockNewsApi.getActiveSyncJob.mockResolvedValue(null); // no active job by default

  // Source CRUD mocks
  mockNewsApi.addSource.mockResolvedValue({ ...defaultSource, id: 'source-new' });
  mockNewsApi.toggleSource.mockResolvedValue([{ ...defaultSource, enabled: false }]);
  mockNewsApi.updateSourceCategory.mockResolvedValue([{ ...defaultSource, categoryHint: 'Updated' }]);
  mockNewsApi.updateSource.mockResolvedValue([{ ...defaultSource, name: 'Updated Source' }]);
  mockNewsApi.deleteSource.mockResolvedValue([]);

  // Article read
  mockNewsApi.markArticleRead.mockResolvedValue([{ ...defaultArticle, isRead: true }]);

  // LLM mocks
  mockNewsApi.saveLlmConfig.mockResolvedValue({ ...defaultLlmConfig, id: 'llm-saved' });
  mockNewsApi.setActiveLlmProvider.mockResolvedValue([
    { ...defaultLlmConfig, isActive: true },
    { ...defaultLlmProviders[1], isActive: false },
  ]);
  mockNewsApi.updateLlmProvider.mockResolvedValue([
    { ...defaultLlmConfig, providerLabel: 'Updated Provider' },
    defaultLlmProviders[1],
  ]);
  mockNewsApi.deleteLlmProvider.mockResolvedValue([defaultLlmConfig]);

  // Sync mocks
  mockNewsApi.syncFeeds.mockResolvedValue({ ...defaultFeedSyncResult });
  mockNewsApi.syncHeadlines.mockResolvedValue({ ...defaultHeadlineSyncResult });
  mockNewsApi.getSyncPreferences.mockResolvedValue({
    automaticSyncEnabled: false,
    syncTime: '08:00',
    syncFrequency: 'daily',
    syncMode: 'headlines',
    timezone: 'UTC',
    limitPerSource: 10,
    lastAutomaticSyncAt: null,
    nextRunAt: null,
    updatedAt: null,
  });
  mockNewsApi.saveSyncPreferences.mockResolvedValue({
    automaticSyncEnabled: false,
    syncTime: '08:00',
    syncFrequency: 'daily',
    syncMode: 'headlines',
    timezone: 'UTC',
    limitPerSource: 10,
    lastAutomaticSyncAt: null,
    nextRunAt: null,
    updatedAt: new Date().toISOString(),
  });
}

describe('useNewsData', () => {
  beforeEach(() => {
    resetMocksWithDefaults();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // INITIAL DATA LOADING
  // ═══════════════════════════════════════════════════════════════════════════
  describe('initial data loading', () => {
    it('on mount with userId and enabled=true, calls all five data methods', async () => {
      renderHook(() => useNewsData('user-1', true));

      await waitFor(() => {
        expect(mockNewsApi.getArticles).toHaveBeenCalledTimes(1);
        expect(mockNewsApi.getSources).toHaveBeenCalledTimes(1);
        expect(mockNewsApi.getLlmConfig).toHaveBeenCalledTimes(1);
        expect(mockNewsApi.getLlmProviders).toHaveBeenCalledTimes(1);
        expect(mockNewsApi.getDailyBriefing).toHaveBeenCalledWith(undefined, 'impact');
      });
    });

    it('sets isLoading=false after all data loads', async () => {
      const { result } = renderHook(() => useNewsData('user-1', true));

      // isLoading starts as true
      expect(result.current.isLoading).toBe(true);

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });
    });

    it('populates state from resolved API data', async () => {
      const articles = [{ ...defaultArticle, id: 'art-1', title: 'Loaded Article' }];
      const sources = [{ ...defaultSource, id: 'src-1', name: 'Loaded Source' }];
      mockNewsApi.getArticles.mockResolvedValue(articles);
      mockNewsApi.getSources.mockResolvedValue(sources);
      mockNewsApi.getLlmConfig.mockResolvedValue({ ...defaultLlmConfig, id: 'cfg-1' });
      mockNewsApi.getLlmProviders.mockResolvedValue([{ ...defaultLlmProviders[0], id: 'prov-1' }]);
      mockNewsApi.getDailyBriefing.mockResolvedValue({ ...defaultBriefing, category: 'test' });

      const { result } = renderHook(() => useNewsData('user-1', true));

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.articles).toEqual(articles);
      expect(result.current.sources).toEqual(sources);
      expect(result.current.llmConfig.id).toBe('cfg-1');
      expect(result.current.llmProviders).toHaveLength(1);
      expect(result.current.llmProviders[0].id).toBe('prov-1');
      expect(result.current.dailyBriefing?.category).toBe('test');
      expect(result.current.dailyBriefingFocus).toBe('impact');
    });

    it('handles partial failures — some calls fail, others succeed', async () => {
      // getLlmConfig fails, everything else succeeds.
      // Since the hook uses Promise.all().then() without .catch(),
      // the rejection causes the .then() to never fire.
      // isLoading stays true. We suppress the unhandled rejection to
      // keep test output clean and verify the hook doesn't crash.
      const articles = [{ ...defaultArticle, id: 'art-ok' }];
      const sources = [{ ...defaultSource, id: 'src-ok' }];
      mockNewsApi.getArticles.mockResolvedValue(articles);
      mockNewsApi.getSources.mockResolvedValue(sources);
      mockNewsApi.getLlmConfig.mockRejectedValue(new Error('LLM config failed'));
      mockNewsApi.getLlmProviders.mockResolvedValue([]);
      mockNewsApi.getDailyBriefing.mockResolvedValue(null);

      // Suppress unhandled rejection noise — preventDefault stops vitest from logging it
      const rejectHandler = (event: PromiseRejectionEvent) => { event.preventDefault(); };
      window.addEventListener('unhandledrejection', rejectHandler);

      const { result } = renderHook(() => useNewsData('user-1', true));

      // Give microtasks a chance to run
      await new Promise((r) => setTimeout(r, 150));

      // .then() never fired, so isLoading stays true
      expect(result.current.isLoading).toBe(true);

      window.removeEventListener('unhandledrejection', rejectHandler);
    });

    it('loads data even with null userId when enabled=true', async () => {
      // The hook's data-loading effect only gates on `enabled` — not userId.
      // Null userId with enabled=true still triggers data loading.
      const { result } = renderHook(() => useNewsData(null, true));

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      // Verify that the API was actually called (hook loads despite null userId)
      expect(mockNewsApi.getArticles).toHaveBeenCalled();
      expect(mockNewsApi.getSources).toHaveBeenCalled();
    });

    it('does NOT load data when enabled=false (regardless of userId)', async () => {
      const { result } = renderHook(() => useNewsData('user-1', false));

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(mockNewsApi.getArticles).not.toHaveBeenCalled();
      expect(result.current.articles).toEqual([]);
      expect(result.current.sources).toEqual([]);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // UNREAD COUNT
  // ═══════════════════════════════════════════════════════════════════════════
  describe('unreadCount', () => {
    it('computes number of articles where isRead is false', async () => {
      const articles: Article[] = [
        { ...defaultArticle, id: 'a1', isRead: false },
        { ...defaultArticle, id: 'a2', isRead: true },
        { ...defaultArticle, id: 'a3', isRead: false },
        { ...defaultArticle, id: 'a4', isRead: true },
        { ...defaultArticle, id: 'a5', isRead: false },
      ];
      mockNewsApi.getArticles.mockResolvedValue(articles);

      const { result } = renderHook(() => useNewsData('user-1', true));

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.unreadCount).toBe(3);
    });

    it('returns 0 when there are no articles', async () => {
      mockNewsApi.getArticles.mockResolvedValue([]);

      const { result } = renderHook(() => useNewsData('user-1', true));

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.unreadCount).toBe(0);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // SOURCE CRUD ACTIONS
  // ═══════════════════════════════════════════════════════════════════════════
  describe('source CRUD actions', () => {
    const newSourceInput: NewSourceInput = {
      name: 'New Feed',
      url: 'https://example.com/new.xml',
      categoryHint: 'News',
    };

    it('addSource(input) calls newsApi.addSource then prepends to sources', async () => {
      const newSource: RssSource = {
        id: 'source-new',
        name: 'New Feed',
        url: 'https://example.com/new.xml',
        categoryHint: 'News',
        enabled: true,
        lastSyncedAt: new Date().toISOString(),
        storyCount: 0,
        averageRelevance: 0,
      };
      mockNewsApi.addSource.mockResolvedValue(newSource);

      const { result } = renderHook(() => useNewsData('user-1', true));
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      await act(async () => {
        await result.current.addSource(newSourceInput);
      });

      expect(mockNewsApi.addSource).toHaveBeenCalledWith(newSourceInput);
      // The new source should be prepended
      expect(result.current.sources[0].id).toBe('source-new');
      expect(result.current.sources[0].name).toBe('New Feed');
    });

    it('toggleSource(id) calls newsApi.toggleSource then updates sources state', async () => {
      const toggledSources: RssSource[] = [
        { ...defaultSource, id: 'source-1', enabled: false },
      ];
      mockNewsApi.toggleSource.mockResolvedValue(toggledSources);

      const { result } = renderHook(() => useNewsData('user-1', true));
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      await act(async () => {
        await result.current.toggleSource('source-1');
      });

      expect(mockNewsApi.toggleSource).toHaveBeenCalledWith('source-1');
      expect(result.current.sources[0].enabled).toBe(false);
    });

    it('updateSourceCategory(id, category) optimistically updates, then reconciles with server', async () => {
      const reconciledSources: RssSource[] = [
        { ...defaultSource, id: 'source-1', categoryHint: 'ServerCategory' },
      ];
      mockNewsApi.updateSourceCategory.mockResolvedValue(reconciledSources);

      const { result } = renderHook(() => useNewsData('user-1', true));
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      // Verify initial state
      const initialSource = result.current.sources.find((s) => s.id === 'source-1');
      expect(initialSource?.categoryHint).toBe('Testing');

      await act(async () => {
        await result.current.updateSourceCategory('source-1', 'OptimisticCategory');
      });

      expect(mockNewsApi.updateSourceCategory).toHaveBeenCalledWith('source-1', 'OptimisticCategory');
      // After reconciliation, should reflect server response
      const updatedSource = result.current.sources.find((s) => s.id === 'source-1');
      expect(updatedSource?.categoryHint).toBe('ServerCategory');
    });

    it('updateSourceCategory(id, category) falls back to getSources on error', async () => {
      mockNewsApi.updateSourceCategory.mockRejectedValue(new Error('Update failed'));
      const fallbackSources: RssSource[] = [
        { ...defaultSource, id: 'source-1', categoryHint: 'FallbackCategory' },
      ];
      mockNewsApi.getSources.mockResolvedValue(fallbackSources);

      const { result } = renderHook(() => useNewsData('user-1', true));
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      await act(async () => {
        await result.current.updateSourceCategory('source-1', 'AnyCategory');
      });

      // getSources should have been called as a fallback
      expect(mockNewsApi.getSources).toHaveBeenCalled();
      const updatedSource = result.current.sources.find((s) => s.id === 'source-1');
      expect(updatedSource?.categoryHint).toBe('FallbackCategory');
    });

    it('updateSource(id, input) calls newsApi.updateSource then updates sources', async () => {
      const updatedSources: RssSource[] = [
        { ...defaultSource, id: 'source-1', name: 'Updated Source Name' },
      ];
      mockNewsApi.updateSource.mockResolvedValue(updatedSources);

      const { result } = renderHook(() => useNewsData('user-1', true));
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      const updateInput: NewSourceInput = {
        name: 'Updated Source Name',
        url: 'https://example.com/updated.xml',
        categoryHint: 'Updated',
      };

      await act(async () => {
        await result.current.updateSource('source-1', updateInput);
      });

      expect(mockNewsApi.updateSource).toHaveBeenCalledWith('source-1', updateInput);
      expect(result.current.sources[0].name).toBe('Updated Source Name');
    });

    it('deleteSource(id) calls newsApi.deleteSource then updates sources', async () => {
      mockNewsApi.deleteSource.mockResolvedValue([]);

      const { result } = renderHook(() => useNewsData('user-1', true));
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      await act(async () => {
        await result.current.deleteSource('source-1');
      });

      expect(mockNewsApi.deleteSource).toHaveBeenCalledWith('source-1');
      expect(result.current.sources).toHaveLength(0);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // ARTICLE READ STATE
  // ═══════════════════════════════════════════════════════════════════════════
  describe('setArticleRead', () => {
    it('optimistically toggles isRead, calls newsApi.markArticleRead, reverts on error', async () => {
      const articles: Article[] = [
        { ...defaultArticle, id: 'a1', isRead: false },
      ];
      mockNewsApi.getArticles.mockResolvedValue(articles);
      // Make markArticleRead fail
      mockNewsApi.markArticleRead.mockRejectedValue(new Error('Network error'));

      const { result } = renderHook(() => useNewsData('user-1', true));
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      const article = result.current.articles.find((a) => a.id === 'a1');
      expect(article?.isRead).toBe(false);

      await act(async () => {
        await result.current.setArticleRead('a1', true);
      });

      // The optimistic update should have been applied, then reverted on error.
      // After revert, the article should be back to isRead=false.
      const revertedArticle = result.current.articles.find((a) => a.id === 'a1');
      expect(revertedArticle?.isRead).toBe(false);
      expect(mockNewsApi.markArticleRead).toHaveBeenCalledWith('a1', true);
    });

    it('optimistically toggles isRead to true and stays on success', async () => {
      const articles: Article[] = [
        { ...defaultArticle, id: 'a1', isRead: false },
      ];
      mockNewsApi.getArticles.mockResolvedValue(articles);
      mockNewsApi.markArticleRead.mockResolvedValue([
        { ...defaultArticle, id: 'a1', isRead: true },
      ]);

      const { result } = renderHook(() => useNewsData('user-1', true));
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      await act(async () => {
        await result.current.setArticleRead('a1', true);
      });

      const updatedArticle = result.current.articles.find((a) => a.id === 'a1');
      expect(updatedArticle?.isRead).toBe(true);
    });

    it('optimistically toggles isRead to false on success', async () => {
      const articles: Article[] = [
        { ...defaultArticle, id: 'a1', isRead: true },
      ];
      mockNewsApi.getArticles.mockResolvedValue(articles);
      mockNewsApi.markArticleRead.mockResolvedValue([
        { ...defaultArticle, id: 'a1', isRead: false },
      ]);

      const { result } = renderHook(() => useNewsData('user-1', true));
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      await act(async () => {
        await result.current.setArticleRead('a1', false);
      });

      const updatedArticle = result.current.articles.find((a) => a.id === 'a1');
      expect(updatedArticle?.isRead).toBe(false);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // LLM ACTIONS
  // ═══════════════════════════════════════════════════════════════════════════
  describe('LLM actions', () => {
    const llmInput: LlmProviderInput = {
      providerLabel: 'My LLM',
      baseUrl: 'https://api.my-llm.com/v1',
      modelName: 'my-model',
      apiKey: 'sk-secret-key-12345678',
      inputTokenCostPerMillion: 5,
      outputTokenCostPerMillion: 15,
    };

    it('saveLlmConfig(input, userId) calls newsApi.saveLlmConfig, then reloads', async () => {
      const savedConfig: LlmProviderConfig = {
        id: 'llm-saved',
        providerLabel: 'My LLM',
        baseUrl: 'https://api.my-llm.com/v1',
        modelName: 'my-model',
        apiKeyPreview: 'sk-s••••5678',
        inputTokenCostPerMillion: 5,
        outputTokenCostPerMillion: 15,
        isActive: true,
        status: 'configured',
        updatedAt: new Date().toISOString(),
      };
      mockNewsApi.saveLlmConfig.mockResolvedValue(savedConfig);

      // Make the follow-up getLlmProviders return the saved config
      const refreshedProviders = [savedConfig];
      mockNewsApi.getLlmProviders.mockResolvedValue(refreshedProviders);

      const { result } = renderHook(() => useNewsData('user-1', true));
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      await act(async () => {
        await result.current.saveLlmConfig(llmInput);
      });

      expect(mockNewsApi.saveLlmConfig).toHaveBeenCalledWith(llmInput, 'user-1');
      // The hook calls getLlmProviders after save to reload
      expect(mockNewsApi.getLlmProviders).toHaveBeenCalled();
      expect(result.current.llmConfig.id).toBe('llm-saved');
      expect(result.current.llmConfig.providerLabel).toBe('My LLM');
    });

    it('setActiveLlmProvider(providerId) calls newsApi.setActiveLlmProvider, then updates state', async () => {
      const switchedProviders: LlmProviderConfig[] = [
        { ...defaultLlmProviders[0], isActive: false },
        { ...defaultLlmProviders[1], isActive: true },
      ];
      mockNewsApi.setActiveLlmProvider.mockResolvedValue(switchedProviders);

      const { result } = renderHook(() => useNewsData('user-1', true));
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      await act(async () => {
        await result.current.setActiveLlmProvider('llm-2');
      });

      expect(mockNewsApi.setActiveLlmProvider).toHaveBeenCalledWith('llm-2');
      // Check that providers state has been updated
      expect(result.current.llmProviders).toHaveLength(2);
      // The hook maps current providers by id and orders them
    });

    it('updateLlmProvider(providerId, input) calls newsApi.updateLlmProvider, then reloads', async () => {
      const updateInput: LlmProviderUpdateInput = {
        providerLabel: 'Updated LLM',
        baseUrl: 'https://api.updated.com/v1',
        modelName: 'updated-model',
        inputTokenCostPerMillion: 10,
        outputTokenCostPerMillion: 30,
      };

      const updatedProviders: LlmProviderConfig[] = [
        { ...defaultLlmProviders[0], providerLabel: 'Updated LLM', isActive: true },
        defaultLlmProviders[1],
      ];
      mockNewsApi.updateLlmProvider.mockResolvedValue(updatedProviders);

      const { result } = renderHook(() => useNewsData('user-1', true));
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      await act(async () => {
        await result.current.updateLlmProvider('llm-1', updateInput);
      });

      expect(mockNewsApi.updateLlmProvider).toHaveBeenCalledWith('llm-1', updateInput, 'user-1');
      expect(result.current.llmProviders[0].providerLabel).toBe('Updated LLM');
    });

    it('deleteLlmProvider(providerId) calls newsApi.deleteLlmProvider, then reloads', async () => {
      const remainingProviders: LlmProviderConfig[] = [defaultLlmProviders[1]];
      mockNewsApi.deleteLlmProvider.mockResolvedValue(remainingProviders);

      const { result } = renderHook(() => useNewsData('user-1', true));
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      await act(async () => {
        await result.current.deleteLlmProvider('llm-1');
      });

      expect(mockNewsApi.deleteLlmProvider).toHaveBeenCalledWith('llm-1', 'user-1');
      expect(result.current.llmProviders).toHaveLength(1);
      expect(result.current.llmProviders[0].id).toBe('llm-2');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // SYNC ACTIONS
  // ═══════════════════════════════════════════════════════════════════════════
  describe('sync actions', () => {
    it('syncFeeds(userId) sets isSyncing=true, calls syncFeeds, sets isSyncing=false on completion', async () => {
      // Use a deferred promise so we can pause inside syncFeeds and observe isSyncing=true
      let resolveSync!: (value: FeedSyncResult) => void;
      mockNewsApi.syncFeeds.mockImplementation(
        () => new Promise<FeedSyncResult>((resolve) => { resolveSync = resolve; }),
      );

      const { result } = renderHook(() => useNewsData('user-1', true));
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.isSyncing).toBe(false);

      // Start sync — do NOT await inside act, just trigger the call
      act(() => {
        result.current.syncFeeds('user-1');
      });

      // State should now be syncing
      await waitFor(() => {
        expect(result.current.isSyncing).toBe(true);
      });
      expect(mockNewsApi.syncFeeds).toHaveBeenCalled();

      // Resolve the sync to let it complete
      await act(async () => {
        resolveSync({ ...defaultFeedSyncResult });
      });

      await waitFor(() => {
        expect(result.current.isSyncing).toBe(false);
      });

      expect(result.current.lastSyncResult).not.toBeNull();
      expect(result.current.lastSyncResult?.userId).toBe('user-1');
      expect(result.current.lastSyncMode).toBe('articles');
    });

    it('syncFeeds sets syncProgress via onProgress callback', async () => {
      let progressCallback: ((event: SyncProgressEvent) => void) | undefined;
      mockNewsApi.syncFeeds.mockImplementation(
        async (_userId, _signal, onProgress) => {
          progressCallback = onProgress;
          // Simulate a progress event
          onProgress?.({
            jobId: 'job-1',
            mode: 'articles',
            status: 'running',
            phase: 'syncing_source',
            message: 'Syncing source 1 of 2',
            current: 1,
            total: 2,
            source: 'Test Source',
          });
          return { ...defaultFeedSyncResult };
        },
      );

      const { result } = renderHook(() => useNewsData('user-1', true));
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      // The hook sets initial progress internally before calling syncFeeds
      expect(result.current.syncProgress).toBeNull();

      await act(async () => {
        await result.current.syncFeeds('user-1');
      });

      // After sync completes, progress should have been updated via the callback
      expect(progressCallback).toBeDefined();
      // The progress callback is passed through to the API; the hook sets initial
      // progress before calling the API. Since the callback fires synchronously
      // inside the mock, the last progress should reflect the callback call.
      expect(result.current.syncProgress?.jobId).toBe('job-1');
      expect(result.current.syncProgress?.phase).toBe('syncing_source');
    });

    it('cancelFeedSync() aborts the signal and sets isSyncing=false', async () => {
      // Make syncFeeds hang (never resolve) so we can cancel
      mockNewsApi.syncFeeds.mockImplementation(
        () => new Promise(() => {}), // never resolves
      );

      const { result } = renderHook(() => useNewsData('user-1', true));
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      // Start sync (won't complete)
      act(() => {
        result.current.syncFeeds('user-1');
      });

      await waitFor(() => {
        expect(result.current.isSyncing).toBe(true);
      });

      // Cancel the sync
      act(() => {
        result.current.cancelFeedSync();
      });

      // cancelFeedSync immediately sets isSyncing=false
      expect(result.current.isSyncing).toBe(false);
      expect(result.current.syncError).toBeNull();
    });

    it('syncHeadlines(userId) sets isSyncingHeadlines=true, calls syncHeadlines, stores result', async () => {
      const headlineResult: HeadlineSyncResult = {
        userId: 'user-1',
        feedSync: { ...defaultFeedSyncResult, sourceCount: 3 },
        briefing: { ...defaultBriefing },
        failures: [],
      };
      mockNewsApi.syncHeadlines.mockResolvedValue(headlineResult);

      const { result } = renderHook(() => useNewsData('user-1', true));
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.isSyncingHeadlines).toBe(false);

      await act(async () => {
        await result.current.syncHeadlines('user-1');
      });

      expect(result.current.isSyncingHeadlines).toBe(false);
      expect(mockNewsApi.syncHeadlines).toHaveBeenCalled();
      expect(result.current.lastSyncResult?.sourceCount).toBe(3);
      expect(result.current.lastSyncMode).toBe('headlines');
    });

    it('reloadDailyBriefing() calls getDailyBriefing and updates state', async () => {
      mockNewsApi.getDailyBriefing.mockResolvedValue({ ...defaultBriefing, category: 'refreshed' });

      const { result } = renderHook(() => useNewsData('user-1', true));
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      await act(async () => {
        await result.current.reloadDailyBriefing('relevance');
      });

      expect(mockNewsApi.getDailyBriefing).toHaveBeenCalledWith(undefined, 'relevance');
      expect(result.current.dailyBriefing?.category).toBe('refreshed');
      expect(result.current.dailyBriefingFocus).toBe('relevance');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // ERROR HANDLING
  // ═══════════════════════════════════════════════════════════════════════════
  describe('error handling', () => {
    it('initial load failure keeps Error within promise chain, isLoading remains true', async () => {
      // All calls fail, Promise.all rejects — the hook has no catch,
      // so isLoading stays true forever. Verify no crash.
      mockNewsApi.getArticles.mockRejectedValue(new Error('API down'));
      mockNewsApi.getSources.mockRejectedValue(new Error('API down'));
      mockNewsApi.getLlmConfig.mockRejectedValue(new Error('API down'));
      mockNewsApi.getLlmProviders.mockRejectedValue(new Error('API down'));
      mockNewsApi.getDailyBriefing.mockRejectedValue(new Error('API down'));

      // Suppress unhandled rejection noise
      const rejectHandler = (event: PromiseRejectionEvent) => { event.preventDefault(); };
      window.addEventListener('unhandledrejection', rejectHandler);

      const { result } = renderHook(() => useNewsData('user-1', true));

      // Wait a moment
      await new Promise((r) => setTimeout(r, 150));

      // isLoading should still be true because .then never fires
      expect(result.current.isLoading).toBe(true);

      window.removeEventListener('unhandledrejection', rejectHandler);
    });

    it('source mutation failure propagates error and does not crash', async () => {
      mockNewsApi.toggleSource.mockRejectedValue(new Error('Toggle failed'));

      const { result } = renderHook(() => useNewsData('user-1', true));
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      // This should throw because the hook does NOT catch errors in toggleSource
      await act(async () => {
        await expect(result.current.toggleSource('source-1')).rejects.toThrow('Toggle failed');
      });
    });

    it('LLM mutation failure propagates error', async () => {
      mockNewsApi.saveLlmConfig.mockRejectedValue(new Error('Save failed'));

      const { result } = renderHook(() => useNewsData('user-1', true));
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      await act(async () => {
        await expect(
          result.current.saveLlmConfig(
            {
              providerLabel: 'Test',
              baseUrl: 'https://test.com',
              modelName: 'test',
              apiKey: 'sk-key',
            },
          ),
        ).rejects.toThrow('Save failed');
      });
    });

    it('syncFeeds catches AbortError silently and does not set syncError', async () => {
      mockNewsApi.syncFeeds.mockRejectedValue(new DOMException('The operation was aborted.', 'AbortError'));

      const { result } = renderHook(() => useNewsData('user-1', true));
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      await act(async () => {
        await result.current.syncFeeds('user-1');
      });

      // AbortError is caught silently, syncError should remain null
      expect(result.current.syncError).toBeNull();
      expect(result.current.isSyncing).toBe(false);
    });

    it('syncFeeds sets syncError on non-abort errors', async () => {
      mockNewsApi.syncFeeds.mockRejectedValue(new Error('Network failure'));

      const { result } = renderHook(() => useNewsData('user-1', true));
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      await act(async () => {
        await result.current.syncFeeds('user-1');
      });

      expect(result.current.syncError).toBe('Network failure');
      expect(result.current.isSyncing).toBe(false);
    });
  });
});
