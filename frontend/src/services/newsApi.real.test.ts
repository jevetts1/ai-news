import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  Article,
  FeedSyncResult,
  HeadlineSyncResult,
  LlmProviderConfig,
  LlmProviderInput,
  LlmProviderUpdateInput,
  NewSourceInput,
  ProfileSyncSettings,
  RssSource,
  SyncProgressEvent,
} from '../types/news';

// ---------------------------------------------------------------------------
// Hoisted mocks – values must be defined before the vi.mock call (which is
// hoisted above all imports).  We keep them simple: just vi.fn() stubs.
// ---------------------------------------------------------------------------
const { mockCallRpc, mockSupabaseFrom, mockSupabase } = vi.hoisted(() => ({
  mockCallRpc: vi.fn(),
  mockSupabaseFrom: vi.fn(),
  mockSupabase: {
    from: vi.fn(),
  },
}));

// Tell Vitest that the supabaseClient module is always mocked.
vi.mock('./supabaseClient', () => ({
  isSupabaseConfigured: true,
  backendApiUrl: 'http://127.0.0.1:8000',
  callRpc: mockCallRpc,
  supabase: mockSupabase,
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Create a chainable mock that mimics the Supabase query-builder.
 * Every method returns the builder itself, and `await`-ing the builder
 * resolves to `{ data, error }` taken from `mockFromResult` (a mutable ref).
 */
let mockFromResult: { data: unknown; error: unknown } = { data: null, error: null };

function makeFromBuilder() {
  const builder = vi.fn() as unknown as Record<string, unknown>;
  const methods = ['select', 'order', 'eq', 'update', 'delete', 'limit', 'single'];
  for (const m of methods) {
    builder[m] = vi.fn(() => builder);
  }
  // Thenable – when awaited the builder resolves to the current mockFromResult
  builder.then = (onFulfilled: any, onRejected: any) =>
    Promise.resolve(mockFromResult).then(onFulfilled, onRejected);
  return builder;
}

// Convenience: make mockSupabase.from call the factory.
function setupSupabaseFrom() {
  const builder = makeFromBuilder();
  mockSupabase.from = mockSupabaseFrom;
  mockSupabaseFrom.mockReturnValue(builder);
}

// ---------------------------------------------------------------------------
// Payload factories matching what the Supabase RPCs return (camelCase via
// jsonb_build_object, except for nested score_inputs / score_reasoning
// JSONB sub-fields which are handled in both conventions).
// ---------------------------------------------------------------------------

const camelArticle = (overrides: Partial<Record<string, unknown>> = {}) => ({
  id: 'art-1',
  title: 'Test Article',
  summary: 'A summary long enough to pass validation.',
  sourceId: 'src-1',
  sourceName: 'Test Source',
  sourceUrl: 'https://example.com/rss',
  sourceCategory: 'research',
  publishedAt: '2026-01-15T10:00:00Z',
  themes: ['ai', 'policy'],
  score: { impact: 80, relevance: 75, novelty: 60, confidence: 85 },
  scoreInputs: {
    impact: {
      scale: { score: 4, reasoning: 'big' },
      severity: { score: 3, reasoning: 'moderate' },
      ripple: { score: 4, reasoning: 'wide' },
      staying_power: { score: 3, reasoning: 'days' },
      surprise: { score: 2, reasoning: 'expected' },
      confidence: { score: 5, reasoning: 'sure' },
      urgency: { score: 4, reasoning: 'soon' },
    },
    relevance: {
      theme_alignments: [
        { score: 80, reasoning: 'strong match', theme: 'ai' },
        { score: 60, reasoning: 'weak match', theme: 'policy' },
      ],
      user_summary_alignment: { score: 70, reasoning: 'good fit' },
    },
  },
  scoreReasoning: {
    impact: 'High impact on industry.',
    relevance: 'Very relevant to readers.',
  },
  readingMinutes: 4,
  url: 'https://example.com/article-1',
  isRead: false,
  tags: ['ai', 'policy', 'research'],
  ...overrides,
});

const camelSource = (overrides: Partial<Record<string, unknown>> = {}) => ({
  id: 'src-1',
  name: 'Test Source',
  url: 'https://example.com/rss',
  categoryHint: 'research',
  enabled: true,
  lastSyncedAt: '2026-01-14T08:00:00Z',
  storyCount: 42,
  averageRelevance: 78,
  ...overrides,
});

const camelSource2 = (overrides: Partial<Record<string, unknown>> = {}) => ({
  id: 'src-2',
  name: 'Second Source',
  url: 'https://example.org/rss',
  categoryHint: 'engineering',
  enabled: true,
  lastSyncedAt: null,
  storyCount: 15,
  averageRelevance: 65,
  ...overrides,
});

const camelLlmProvider = (overrides: Partial<Record<string, unknown>> = {}) => ({
  id: 'cred-1',
  providerLabel: 'OpenAI',
  baseUrl: 'https://api.openai.com/v1',
  modelName: 'gpt-4o',
  apiKeyPreview: 'sk-••••1234',
  inputTokenCostPerMillion: 5,
  outputTokenCostPerMillion: 15,
  isActive: true,
  status: 'configured',
  updatedAt: '2026-06-01T12:00:00Z',
  ...overrides,
});

// ---------------------------------------------------------------------------
// Test suite
// ---------------------------------------------------------------------------

describe('newsApi (real-Supabase path)', () => {
  let newsApi: typeof import('./newsApi').newsApi;

  beforeEach(async () => {
    vi.resetModules();
    vi.clearAllMocks();

    // Default mockFromResult – individual tests can override.
    mockFromResult = { data: null, error: null };
    setupSupabaseFrom();

    // Re-import to get a clean singleton.
    const mod = await import('./newsApi');
    newsApi = mod.newsApi;
  });

  // =====================================================================
  // Articles
  // =====================================================================

  describe('getArticles', () => {
    it('calls callRpc("list_articles") and returns normalized articles', async () => {
      const raw = [camelArticle()];
      mockCallRpc.mockResolvedValueOnce(raw);

      const articles = await newsApi.getArticles();

      expect(mockCallRpc).toHaveBeenCalledWith('list_articles');
      expect(articles).toHaveLength(1);

      const art = articles[0];
      // RPC returns camelCase; normalizeArticle preserves them and adds
      // computed fields (themes fallback, score, scoreInputs, scoreReasoning).
      expect(art.sourceId).toBe('src-1');
      expect(art.sourceName).toBe('Test Source');
      expect(art.sourceCategory).toBe('research');
      expect(art.publishedAt).toBe('2026-01-15T10:00:00Z');
      expect(art.readingMinutes).toBe(4);
      expect(art.isRead).toBe(false);
      expect(art.tags).toEqual(['ai', 'policy', 'research']);

      // Score normalization
      expect(art.score).toBeDefined();
      // novelty = surprise.score (rubric 2 → display 30)
      // confidence = confidence.score (rubric 5 → display 100)
      // impact = weighted sum: 75*0.25 + 50*0.25 + 75*0.15 + 50*0.15 + 30*0.10 + 100*0.05 + 75*0.05 = 61.75 → 62
      // relevance = average of themeAlignments + userSummaryAlignment = (80+60+70)/3 = 70
      expect(art.score.novelty).toBe(30);
      expect(art.score.confidence).toBe(100);
      expect(art.score.impact).toBe(62);
      expect(art.score.relevance).toBe(70);

      // scoreInputs normalized (snake_case sub-fields → camelCase via normalizeScoreInputs)
      expect(art.scoreInputs).toBeDefined();
      expect(art.scoreInputs!.impact.stayingPower.score).toBe(50); // rubric 3→50 via mapRubricToDisplay
      expect(art.scoreInputs!.relevance.themeAlignments).toHaveLength(2);
      expect(art.scoreInputs!.relevance.themeAlignments[0].theme).toBe('ai');
      expect(art.scoreInputs!.relevance.userSummaryAlignment.score).toBe(70);

      // scoreReasoning normalized
      expect(art.scoreReasoning).toEqual({
        impact: 'High impact on industry.',
        relevance: 'Very relevant to readers.',
      });

      // themes from the themes field
      expect(art.themes).toEqual(['ai', 'policy']);
    });

    it('falls back to categories when themes is empty', async () => {
      const raw = [camelArticle({ themes: [], categories: ['cat-a', 'cat-b'] })];
      mockCallRpc.mockResolvedValueOnce(raw);

      const articles = await newsApi.getArticles();
      expect(articles[0].themes).toEqual(['cat-a', 'cat-b']);
    });

    it('falls back to single category when themes is empty', async () => {
      const raw = [camelArticle({ themes: [], category: 'standalone' })];
      mockCallRpc.mockResolvedValueOnce(raw);

      const articles = await newsApi.getArticles();
      expect(articles[0].themes).toEqual(['standalone']);
    });

    it('returns empty array for empty article list', async () => {
      mockCallRpc.mockResolvedValueOnce([]);
      const articles = await newsApi.getArticles();
      expect(articles).toEqual([]);
    });

    it('handles null scoreInputs gracefully', async () => {
      const raw = [camelArticle({ scoreInputs: null, scoreReasoning: null })];
      mockCallRpc.mockResolvedValueOnce(raw);

      const articles = await newsApi.getArticles();
      expect(articles[0].scoreInputs).toBeUndefined();
      expect(articles[0].scoreReasoning).toBeUndefined();
      // score should still be populated from raw score
      expect(articles[0].score.impact).toBe(80);
      expect(articles[0].score.relevance).toBe(75);
    });

    it('normalizes missing sourceCategory to empty string', async () => {
      const raw = [camelArticle({ sourceCategory: undefined, sourceId: 'src-x' })];
      mockCallRpc.mockResolvedValueOnce(raw);

      const articles = await newsApi.getArticles();
      expect(articles[0].sourceCategory).toBe('');
    });

    it('clamps score values outside 0-100 range', async () => {
      const raw = [
        camelArticle({
          score: { impact: 150, relevance: -10, novelty: 999, confidence: 50 },
          scoreInputs: null,
          scoreReasoning: null,
        }),
      ];
      mockCallRpc.mockResolvedValueOnce(raw);

      const articles = await newsApi.getArticles();
      expect(articles[0].score.impact).toBe(100);
      expect(articles[0].score.relevance).toBe(0);
      expect(articles[0].score.novelty).toBe(100);
      expect(articles[0].score.confidence).toBe(50);
    });
  });

  // =====================================================================
  // Sources
  // =====================================================================

  describe('getSources', () => {
    it('calls callRpc("list_feed_sources") and returns normalized sources', async () => {
      const raw = [camelSource()];
      mockCallRpc.mockResolvedValueOnce(raw);

      const sources = await newsApi.getSources();

      expect(mockCallRpc).toHaveBeenCalledWith('list_feed_sources');
      expect(sources).toHaveLength(1);

      const src = sources[0];
      expect(src.id).toBe('src-1');
      expect(src.name).toBe('Test Source');
      expect(src.url).toBe('https://example.com/rss');
      expect(src.categoryHint).toBe('research');
      expect(src.enabled).toBe(true);
      expect(src.lastSyncedAt).toBe('2026-01-14T08:00:00Z');
      expect(src.storyCount).toBe(42);
      expect(src.averageRelevance).toBe(78);
    });

    it('normalizes null last_synced_at', async () => {
      mockCallRpc.mockResolvedValueOnce([camelSource({ lastSyncedAt: null })]);
      const sources = await newsApi.getSources();
      expect(sources[0].lastSyncedAt).toBeNull();
    });
  });

  describe('addSource', () => {
    it('calls callRpc("upsert_feed_source") and returns normalized source', async () => {
      mockCallRpc.mockResolvedValueOnce(camelSource());

      const input: NewSourceInput = {
        name: 'Test Source',
        url: 'https://example.com/rss',
        categoryHint: 'research',
      };
      const source = await newsApi.addSource(input);

      expect(mockCallRpc).toHaveBeenCalledWith('upsert_feed_source', {
        p_title: 'Test Source',
        p_feed_url: 'https://example.com/rss',
        p_category_hint: 'research',
        p_enabled: true,
      });
      expect(source.id).toBe('src-1');
      expect(source.categoryHint).toBe('research');
    });

    it('trims whitespace from categoryHint', async () => {
      mockCallRpc.mockResolvedValueOnce(camelSource({ categoryHint: '' }));

      const input: NewSourceInput = {
        name: 'Src',
        url: 'https://x.com/rss',
        categoryHint: '  research  ',
      };
      await newsApi.addSource(input);

      expect(mockCallRpc).toHaveBeenCalledWith(
        'upsert_feed_source',
        expect.objectContaining({ p_category_hint: 'research' }),
      );
    });
  });

  describe('toggleSource', () => {
    it('toggles enabled state via RPCs', async () => {
      // list_feed_sources returns the source
      mockCallRpc.mockResolvedValueOnce([camelSource({ enabled: true })]);
      // set_feed_source_enabled returns toggled sources
      mockCallRpc.mockResolvedValueOnce([camelSource({ enabled: false })]);

      const sources = await newsApi.toggleSource('src-1');

      expect(mockCallRpc).toHaveBeenNthCalledWith(1, 'list_feed_sources');
      expect(mockCallRpc).toHaveBeenNthCalledWith(2, 'set_feed_source_enabled', {
        p_source_id: 'src-1',
        p_enabled: false,
      });
      expect(sources[0].enabled).toBe(false);
    });

    it('returns all sources when target source not found', async () => {
      mockCallRpc.mockResolvedValueOnce([camelSource2()]); // source-1 not in list
      mockCallRpc.mockResolvedValueOnce([camelSource2()]);

      const sources = await newsApi.toggleSource('src-1');
      expect(sources).toHaveLength(1);
      expect(sources[0].id).toBe('src-2');
    });
  });

  describe('updateSourceCategory', () => {
    it('calls callRpc("update_feed_source_category")', async () => {
      mockCallRpc.mockResolvedValueOnce([camelSource({ categoryHint: 'new-cat' })]);

      const sources = await newsApi.updateSourceCategory('src-1', '  new-cat  ');

      expect(mockCallRpc).toHaveBeenCalledWith('update_feed_source_category', {
        p_source_id: 'src-1',
        p_category_hint: 'new-cat',
      });
      expect(sources[0].categoryHint).toBe('new-cat');
    });

    it('falls back to upsert_feed_source when update RPC fails', async () => {
      mockCallRpc.mockRejectedValueOnce(new Error('RPC unavailable'));
      mockCallRpc.mockResolvedValueOnce([camelSource({ categoryHint: 'old' })]); // list
      mockCallRpc.mockResolvedValueOnce(camelSource()); // upsert result
      mockCallRpc.mockResolvedValueOnce([camelSource({ categoryHint: 'new-cat' })]); // list after

      const sources = await newsApi.updateSourceCategory('src-1', 'new-cat');

      expect(mockCallRpc).toHaveBeenNthCalledWith(2, 'list_feed_sources');
      expect(mockCallRpc).toHaveBeenNthCalledWith(3, 'upsert_feed_source', expect.objectContaining({
        p_category_hint: 'new-cat',
      }));
      expect(sources[0].categoryHint).toBe('new-cat');
    });
  });

  describe('updateSource', () => {
    it('calls callRpc("update_feed_source")', async () => {
      mockCallRpc.mockResolvedValueOnce([camelSource({ name: 'Updated', url: 'https://updated.com/rss' })]);

      const input: NewSourceInput = {
        name: 'Updated',
        url: 'https://updated.com/rss',
        categoryHint: '  eng  ',
      };
      const sources = await newsApi.updateSource('src-1', input);

      expect(mockCallRpc).toHaveBeenCalledWith('update_feed_source', {
        p_source_id: 'src-1',
        p_title: 'Updated',
        p_feed_url: 'https://updated.com/rss',
        p_category_hint: 'eng',
      });
      expect(sources[0].name).toBe('Updated');
    });
  });

  describe('deleteSource', () => {
    it('calls callRpc("delete_feed_source")', async () => {
      mockCallRpc.mockResolvedValueOnce([]);

      const sources = await newsApi.deleteSource('src-1');

      expect(mockCallRpc).toHaveBeenCalledWith('delete_feed_source', {
        p_source_id: 'src-1',
      });
      expect(sources).toEqual([]);
    });
  });

  // =====================================================================
  // Articles read state
  // =====================================================================

  describe('markArticleRead', () => {
    it('calls callRpc("mark_article_read")', async () => {
      const rawUpdated = [camelArticle({ isRead: true })];
      mockCallRpc.mockResolvedValueOnce(rawUpdated);

      const articles = await newsApi.markArticleRead('art-1', true);

      expect(mockCallRpc).toHaveBeenCalledWith('mark_article_read', {
        p_article_id: 'art-1',
        p_is_read: true,
      });
      expect(articles[0].isRead).toBe(true);
    });
  });

  // =====================================================================
  // Sync preferences
  // =====================================================================

  describe('getSyncPreferences', () => {
    it('calls callRpc("get_sync_preferences")', async () => {
      const camelPrefs = {
        automaticSyncEnabled: true,
        syncTime: '09:30',
        syncFrequency: 'daily',
        syncMode: 'headlines',
        timezone: 'America/New_York',
        limitPerSource: 5,
        lastAutomaticSyncAt: '2026-06-01T08:00:00Z',
        nextRunAt: '2026-06-02T08:00:00Z',
        updatedAt: '2026-06-01T00:00:00Z',
      };
      mockCallRpc.mockResolvedValueOnce(camelPrefs);

      const prefs = await newsApi.getSyncPreferences();

      expect(mockCallRpc).toHaveBeenCalledWith('get_sync_preferences');
      expect(prefs.automaticSyncEnabled).toBe(true);
      expect(prefs.syncTime).toBe('09:30');
      expect(prefs.syncFrequency).toBe('daily');
      expect(prefs.syncMode).toBe('headlines');
      expect(prefs.timezone).toBe('America/New_York');
      expect(prefs.limitPerSource).toBe(5);
      expect(prefs.lastAutomaticSyncAt).toBe('2026-06-01T08:00:00Z');
      expect(prefs.nextRunAt).toBe('2026-06-02T08:00:00Z');
    });

    it('normalizes missing fields', async () => {
      mockCallRpc.mockResolvedValueOnce(null);
      const prefs = await newsApi.getSyncPreferences();
      expect(prefs.automaticSyncEnabled).toBe(false);
      expect(prefs.syncTime).toBe('08:00');
      expect(prefs.syncFrequency).toBe('daily');
    });
  });

  describe('saveSyncPreferences', () => {
    it('calls callRpc("save_sync_preferences") with snake-case params', async () => {
      const settings: ProfileSyncSettings = {
        automaticSyncEnabled: true,
        syncTime: '10:00',
        syncFrequency: 'weekly',
        syncMode: 'headlines',
        timezone: 'Europe/London',
        limitPerSource: 3,
        lastAutomaticSyncAt: null,
        nextRunAt: null,
        updatedAt: null,
      };
      mockCallRpc.mockResolvedValueOnce({
        automaticSyncEnabled: true,
        syncTime: '10:00',
        syncFrequency: 'weekly',
        syncMode: 'headlines',
        timezone: 'Europe/London',
        limitPerSource: 3,
      });

      const result = await newsApi.saveSyncPreferences('user-1', settings);

      expect(mockCallRpc).toHaveBeenCalledWith('save_sync_preferences', {
        p_enabled: true,
        p_mode: 'headlines',
        p_frequency: 'weekly',
        p_sync_time: '10:00',
        p_timezone: 'Europe/London',
        p_limit_per_source: 3,
      });
      expect(result.automaticSyncEnabled).toBe(true);
    });
  });

  // =====================================================================
  // LLM Config
  // =====================================================================

  describe('getLlmConfig', () => {
    it('calls callRpc("get_llm_provider_config") and enriches with usage stats', async () => {
      mockCallRpc.mockResolvedValueOnce(camelLlmProvider());
      // Mock supabase usage events query
      mockFromResult = { data: [], error: null };

      const config = await newsApi.getLlmConfig();

      expect(mockCallRpc).toHaveBeenCalledWith('get_llm_provider_config');
      expect(config.id).toBe('cred-1');
      expect(config.providerLabel).toBe('OpenAI');
      expect(config.baseUrl).toBe('https://api.openai.com/v1');
      expect(config.modelName).toBe('gpt-4o');
      expect(config.apiKeyPreview).toBe('sk-••••1234');
      expect(config.inputTokenCostPerMillion).toBe(5);
      expect(config.outputTokenCostPerMillion).toBe(15);
      expect(config.isActive).toBe(true);
      expect(config.status).toBe('configured');
      expect(config.stats).toBeDefined();
    });

    it('falls back to direct table query when RPC fails', async () => {
      mockCallRpc.mockRejectedValueOnce(new Error('RPC not found'));
      // Fallback: supabase.from('user_llm_credentials').select(...).order(...)
      // DB rows use snake_case — providerFromCredentialRow maps them.
      mockFromResult = {
        data: [
          {
            id: 'cred-fb',
            provider_label: 'Fallback',
            base_url: 'https://fb.example.com',
            model: 'fb-model',
            masked_api_key: 'fb-••••key',
            input_token_cost_per_million: 3,
            output_token_cost_per_million: 8,
            is_active: true,
            updated_at: '2026-05-01T00:00:00Z',
          },
        ],
        error: null,
      };

      const config = await newsApi.getLlmConfig();
      expect(config.id).toBe('cred-fb');
      expect(config.providerLabel).toBe('Fallback');
      expect(config.isActive).toBe(true);
    });
  });

  describe('getLlmProviders', () => {
    it('calls callRpc("list_llm_provider_configs") with usage stats', async () => {
      mockCallRpc.mockResolvedValueOnce([camelLlmProvider()]);
      mockFromResult = { data: [], error: null };

      const providers = await newsApi.getLlmProviders();

      expect(mockCallRpc).toHaveBeenCalledWith('list_llm_provider_configs');
      expect(providers).toHaveLength(1);
      expect(providers[0].id).toBe('cred-1');
      expect(providers[0].stats).toBeDefined();
    });

    it('falls back to direct table query when RPC fails', async () => {
      mockCallRpc.mockRejectedValueOnce(new Error('RPC not found'));
      mockFromResult = {
        data: [
          {
            id: 'cred-db',
            provider_label: 'DirectDB',
            base_url: 'https://db.example.com',
            model: 'db-model',
            masked_api_key: 'db-••••key',
            input_token_cost_per_million: null,
            output_token_cost_per_million: null,
            is_active: true,
            updated_at: '2026-04-01T00:00:00Z',
          },
        ],
        error: null,
      };

      const providers = await newsApi.getLlmProviders();
      expect(providers).toHaveLength(1);
      expect(providers[0].id).toBe('cred-db');
      expect(providers[0].inputTokenCostPerMillion).toBeNull();
    });
  });

  describe('saveLlmConfig', () => {
    it('POSTs to the backend and returns the saved config', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          id: 'new-cred',
          provider_label: 'MyProvider',
          base_url: 'https://api.myprovider.com/v1',
          model: 'my-model',
          masked_api_key: 'sk-••••abcd',
          input_token_cost_per_million: 2.5,
          output_token_cost_per_million: 7.5,
          is_active: true,
        }),
      });
      global.fetch = mockFetch as any;

      const input: LlmProviderInput = {
        providerLabel: '  MyProvider  ',
        baseUrl: 'https://api.myprovider.com/v1',
        modelName: 'my-model',
        apiKey: 'sk-secret-key',
        inputTokenCostPerMillion: 2.5,
        outputTokenCostPerMillion: 7.5,
      };

      const config = await newsApi.saveLlmConfig(input, 'user-1');

      expect(mockFetch).toHaveBeenCalledWith(
        'http://127.0.0.1:8000/llm/credentials',
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('"user_id":"user-1"'),
        }),
      );
      expect(config.id).toBe('new-cred');
      expect(config.providerLabel).toBe('MyProvider');
      expect(config.apiKeyPreview).toBe('sk-••••abcd');
      expect(config.status).toBe('configured');
    });

    it('throws when userId is not provided', async () => {
      await expect(
        newsApi.saveLlmConfig(
          {
            providerLabel: 'P',
            baseUrl: 'https://x.com',
            modelName: 'm',
            apiKey: 'k',
          },
          undefined,
        ),
      ).rejects.toThrow('Sign in before saving LLM settings.');
    });

    it('throws on non-ok backend response', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        json: async () => ({}),
      }) as any;

      await expect(
        newsApi.saveLlmConfig(
          {
            providerLabel: 'P',
            baseUrl: 'https://x.com',
            modelName: 'm',
            apiKey: 'k',
          },
          'user-1',
        ),
      ).rejects.toThrow('Unable to save LLM settings.');
    });
  });

  describe('setActiveLlmProvider', () => {
    it('calls callRpc("set_active_llm_provider")', async () => {
      mockCallRpc.mockResolvedValueOnce([camelLlmProvider({ isActive: true })]);

      const providers = await newsApi.setActiveLlmProvider('cred-1');

      expect(mockCallRpc).toHaveBeenCalledWith('set_active_llm_provider', {
        p_credential_id: 'cred-1',
      });
      expect(providers).toHaveLength(1);
    });
  });

  describe('updateLlmProvider', () => {
    const baseInput: LlmProviderUpdateInput = {
      providerLabel: 'Updated',
      baseUrl: 'https://updated.example.com',
      modelName: 'updated-model',
    };

    it('updates via callRpc when no API key change', async () => {
      mockCallRpc.mockResolvedValueOnce([camelLlmProvider({ providerLabel: 'Updated' })]);

      const providers = await newsApi.updateLlmProvider('cred-1', baseInput, 'user-1');

      expect(mockCallRpc).toHaveBeenCalledWith('update_llm_provider', {
        p_credential_id: 'cred-1',
        p_provider_label: 'Updated',
        p_base_url: 'https://updated.example.com',
        p_model: 'updated-model',
        p_input_token_cost_per_million: null,
        p_output_token_cost_per_million: null,
      });
      expect(providers[0].providerLabel).toBe('Updated');
    });

    it('uses backend fetch when API key is being changed', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({}),
      });
      global.fetch = mockFetch as any;
      // getLlmProviders is called after the fetch — RPC returns camelCase
      mockCallRpc.mockResolvedValueOnce([camelLlmProvider({ providerLabel: 'Updated', apiKeyPreview: 'sk-••••new' })]);

      const input: LlmProviderUpdateInput = {
        ...baseInput,
        apiKey: 'sk-new-secret-key',
      };

      const providers = await newsApi.updateLlmProvider('cred-1', input, 'user-1');

      expect(mockFetch).toHaveBeenCalledWith(
        'http://127.0.0.1:8000/llm/credentials/cred-1',
        expect.objectContaining({
          method: 'PUT',
          body: expect.stringContaining('sk-new-secret-key'),
        }),
      );
      // After fetch, getLlmProviders is called
      expect(mockCallRpc).toHaveBeenCalledWith('list_llm_provider_configs');
    });

    it('throws when userId is not provided', async () => {
      await expect(
        newsApi.updateLlmProvider('cred-1', baseInput),
      ).rejects.toThrow('Sign in before updating LLM settings.');
    });
  });

  describe('deleteLlmProvider', () => {
    it('calls callRpc("delete_llm_provider")', async () => {
      mockCallRpc.mockResolvedValueOnce([]);

      const providers = await newsApi.deleteLlmProvider('cred-1', 'user-1');

      expect(mockCallRpc).toHaveBeenCalledWith('delete_llm_provider', {
        p_credential_id: 'cred-1',
      });
      expect(providers).toEqual([]);
    });

    it('throws when userId is not provided', async () => {
      await expect(
        newsApi.deleteLlmProvider('cred-1'),
      ).rejects.toThrow('Sign in before deleting LLM settings.');
    });
  });

  // =====================================================================
  // Sync Jobs
  // =====================================================================

  describe('syncFeeds', () => {
    const feedResult: FeedSyncResult = {
      userId: 'user-1',
      sourceCount: 3,
      discovered: 50,
      skippedDuplicates: 5,
      crawled: 45,
      parsed: 40,
      persisted: 38,
      failures: [],
    };

    const snakeFeedResult = {
      user_id: 'user-1',
      source_count: 3,
      discovered: 50,
      skipped_duplicates: 5,
      crawled: 45,
      parsed: 40,
      persisted: 38,
      failures: [],
    };

    it('POSTs to /feeds/sync/jobs and polls until completed', async () => {
      const onProgress = vi.fn();

      const mockFetch = vi.fn()
        // POST to start job
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ jobId: 'job-1' }),
        })
        // GET poll — completed
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            jobId: 'job-1',
            mode: 'articles',
            status: 'completed',
            phase: 'done',
            message: 'Sync complete',
            result: snakeFeedResult,
          } satisfies SyncProgressEvent),
        });

      global.fetch = mockFetch as any;

      const result = await newsApi.syncFeeds('user-1', undefined, onProgress);

      // POST call
      expect(mockFetch).toHaveBeenNthCalledWith(1, 'http://127.0.0.1:8000/feeds/sync/jobs', expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          user_id: 'user-1',
          source_id: undefined,
          briefing_category: null,
          briefing_focus: 'balanced',
          briefing_only: false,
          limit_per_source: 10,
        }),
      }));

      // GET poll
      expect(mockFetch).toHaveBeenNthCalledWith(2, 'http://127.0.0.1:8000/sync/jobs/job-1');

      expect(onProgress).toHaveBeenCalled();
      expect(result).toEqual(feedResult);
    });

    it('passes source_id when provided', async () => {
      const mockFetch = vi.fn()
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ jobId: 'job-2' }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            jobId: 'job-2',
            mode: 'articles',
            status: 'completed',
            phase: 'done',
            message: 'Done',
            result: snakeFeedResult,
          }),
        });
      global.fetch = mockFetch as any;

      await newsApi.syncFeeds('user-1', undefined, undefined, 'src-specific');

      expect(mockFetch).toHaveBeenNthCalledWith(1, expect.any(String), expect.objectContaining({
        body: expect.stringContaining('"source_id":"src-specific"'),
      }));
    });

    it('throws when userId is not provided', async () => {
      await expect(newsApi.syncFeeds()).rejects.toThrow('Sign in before syncing feeds.');
    });

    it('throws on non-ok POST response', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        json: async () => ({ detail: 'Server error' }),
      }) as any;

      await expect(newsApi.syncFeeds('user-1')).rejects.toThrow('Server error');
    });

    it('throws when poll returns failed status', async () => {
      const mockFetch = vi.fn()
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ jobId: 'job-fail' }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            jobId: 'job-fail',
            mode: 'articles',
            status: 'failed',
            phase: 'error',
            message: 'Sync failed due to network error',
          }),
        });
      global.fetch = mockFetch as any;

      await expect(newsApi.syncFeeds('user-1')).rejects.toThrow('Sync failed due to network error');
    });

    it('throws on non-ok GET poll response', async () => {
      const mockFetch = vi.fn()
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ jobId: 'job-bad' }),
        })
        .mockResolvedValueOnce({
          ok: false,
          json: async () => ({ detail: 'Not found' }),
        });
      global.fetch = mockFetch as any;

      await expect(newsApi.syncFeeds('user-1')).rejects.toThrow('Not found');
    });

    it('handles polling progress: running → completed', async () => {
      // Mock setTimeout to resolve immediately
      vi.spyOn(window, 'setTimeout').mockImplementation((fn: any) => {
        fn();
        return 1 as any;
      });
      vi.spyOn(window, 'clearTimeout').mockImplementation(() => {});

      const onProgress = vi.fn();
      const mockFetch = vi.fn()
        // POST: start job
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ jobId: 'job-progress' }),
        })
        // Poll 1: running
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            jobId: 'job-progress',
            mode: 'articles',
            status: 'running',
            phase: 'syncing_source',
            message: 'Syncing source 1 of 3...',
            current: 1,
            total: 3,
          }),
        })
        // Poll 2: running
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            jobId: 'job-progress',
            mode: 'articles',
            status: 'running',
            phase: 'syncing_source',
            message: 'Syncing source 2 of 3...',
            current: 2,
            total: 3,
          }),
        })
        // Poll 3: completed
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            jobId: 'job-progress',
            mode: 'articles',
            status: 'completed',
            phase: 'done',
            message: 'Sync complete',
            result: snakeFeedResult,
          }),
        });

      global.fetch = mockFetch as any;

      const result = await newsApi.syncFeeds('user-1', undefined, onProgress);

      expect(mockFetch).toHaveBeenCalledTimes(4); // POST + 3 polls
      expect(onProgress).toHaveBeenCalledTimes(3);
      expect(onProgress.mock.calls[0][0].status).toBe('running');
      expect(result).toEqual(feedResult);
    });
  });

  describe('syncHeadlines', () => {
    const snakeHeadlineResult = {
      user_id: 'user-1',
      feed_sync: {
        user_id: 'user-1',
        source_count: 2,
        discovered: 30,
        skipped_duplicates: 2,
        crawled: 28,
        parsed: 25,
        persisted: 23,
        failures: [],
      },
      briefing: null,
      failures: [],
    };

    it('POSTs to /headlines/sync/jobs and polls until completed', async () => {
      const onProgress = vi.fn();
      const mockFetch = vi.fn()
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ jobId: 'hl-job-1' }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            jobId: 'hl-job-1',
            mode: 'headlines',
            status: 'completed',
            phase: 'done',
            message: 'Done',
            result: snakeHeadlineResult,
          }),
        });
      global.fetch = mockFetch as any;

      const result = await newsApi.syncHeadlines('user-1', undefined, onProgress);

      expect(mockFetch).toHaveBeenNthCalledWith(1, 'http://127.0.0.1:8000/headlines/sync/jobs', expect.objectContaining({
        method: 'POST',
        body: expect.stringContaining('"user_id":"user-1"'),
      }));
      expect(result.userId).toBe('user-1');
      expect(result.feedSync.sourceCount).toBe(2);
      expect(result.feedSync.persisted).toBe(23);
      expect(onProgress).toHaveBeenCalled();
    });

    it('passes category and focus parameters', async () => {
      const mockFetch = vi.fn()
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ jobId: 'hl-cat' }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            jobId: 'hl-cat',
            mode: 'headlines',
            status: 'completed',
            phase: 'done',
            message: 'Done',
            result: snakeHeadlineResult,
          }),
        });
      global.fetch = mockFetch as any;

      await newsApi.syncHeadlines('user-1', undefined, undefined, 'ai', 'impact', true);

      const body = JSON.parse(
        (mockFetch.mock.calls[0] as any)[1].body,
      );
      expect(body.briefing_category).toBe('ai');
      expect(body.briefing_focus).toBe('impact');
      expect(body.briefing_only).toBe(true);
    });

    it('throws when userId is not provided', async () => {
      await expect(newsApi.syncHeadlines()).rejects.toThrow('Sign in before syncing headlines.');
    });
  });

  describe('getActiveSyncJob', () => {
    it('returns the active job when one exists', async () => {
      const job: SyncProgressEvent = {
        jobId: 'active-1',
        mode: 'articles',
        status: 'running',
        phase: 'syncing_source',
        message: 'Working...',
        current: 1,
        total: 5,
      };
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => job,
      }) as any;

      const result = await newsApi.getActiveSyncJob({ userId: 'user-1' });

      expect(result).toEqual(job);
    });

    it('returns null on 404', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
        json: async () => ({}),
      }) as any;

      const result = await newsApi.getActiveSyncJob({ userId: 'user-1' });
      expect(result).toBeNull();
    });

    it('throws on non-404 error', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        json: async () => ({ detail: 'Internal error' }),
      }) as any;

      await expect(
        newsApi.getActiveSyncJob({ userId: 'user-1' }),
      ).rejects.toThrow('Internal error');
    });
  });

  describe('resumeSyncJob', () => {
    it('polls the given job until completed', async () => {
      const onProgress = vi.fn();
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          jobId: 'resume-1',
          mode: 'articles',
          status: 'completed',
          phase: 'done',
          message: 'Resumed and done',
          result: { test: 'result' },
        }),
      });
      global.fetch = mockFetch as any;

      const result = await newsApi.resumeSyncJob('resume-1', undefined, onProgress);

      expect(mockFetch).toHaveBeenCalledWith('http://127.0.0.1:8000/sync/jobs/resume-1');
      expect(onProgress).toHaveBeenCalled();
      expect(result).toEqual({ test: 'result' });
    });
  });
});
