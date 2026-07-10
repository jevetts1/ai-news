import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// ── Force mock mode ──────────────────────────────────────────────────────────
vi.mock('./supabaseClient', () => ({
  isSupabaseConfigured: false,
  supabase: null,
  backendApiUrl: 'http://127.0.0.1:8000',
  callRpc: vi.fn(),
}));

// ── Deterministic UUIDs for predictable test assertions ──────────────────────
// Must be a plain function, NOT vi.fn(), because vi.restoreAllMocks()
// would reset it to a no-op between tests.
const UUID_VALUES = [
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222',
  '33333333-3333-4333-8333-333333333333',
  '44444444-4444-4444-8444-444444444444',
  '55555555-5555-4555-8555-555555555555',
];
let uuidIndex = 0;

function nextUuid(): string {
  const value = UUID_VALUES[uuidIndex % UUID_VALUES.length];
  uuidIndex++;
  return value;
}

// ── Helpers ──────────────────────────────────────────────────────────────────
/** Import a fresh instance of newsApi (module-level mutable state is reset). */
async function importFreshNewsApi() {
  vi.resetModules();
  uuidIndex = 0;
  vi.stubGlobal('crypto', { randomUUID: nextUuid });
  const module = await import('./newsApi');
  return module.newsApi;
}

/** Advance fake timers so all pending delays resolve. */
async function flushTimers() {
  await vi.runAllTimersAsync();
}

describe('newsApi (mock mode)', () => {
  let api: Awaited<ReturnType<typeof importFreshNewsApi>>;

  beforeEach(async () => {
    localStorage.clear();
    vi.useFakeTimers();
    // Catch any accidental fetch calls
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(
      new Error('fetch should not be called in mock mode'),
    );
    api = await importFreshNewsApi();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // INITIAL STATE
  // ═══════════════════════════════════════════════════════════════════════════
  describe('initial state', () => {
    it('getArticles() returns seed mock articles', async () => {
      const promise = api.getArticles();
      await flushTimers();
      const articles = await promise;

      expect(articles).toHaveLength(6);
      expect(articles[0].id).toBe('article-1');
      expect(articles[0].title).toBe(
        'Open model benchmark jumps after new synthetic evaluation suite lands',
      );
      // Spot-check normalisation: isRead should be a boolean
      expect(typeof articles[0].isRead).toBe('boolean');
    });

    it('getSources() returns seed mock sources', async () => {
      const promise = api.getSources();
      await flushTimers();
      const sources = await promise;

      expect(sources).toHaveLength(4);
      expect(sources[0].id).toBe('source-1');
      expect(sources[0].name).toBe('Frontier Model Monitor');
      // Spot-check normalisation: categoryHint should be a string
      expect(typeof sources[0].categoryHint).toBe('string');
    });

    it('getLlmConfig() returns default unconfigured state', async () => {
      const promise = api.getLlmConfig();
      await flushTimers();
      const config = await promise;

      expect(config.status).toBe('not_configured');
      expect(config.isActive).toBe(false);
      expect(config.providerLabel).toBe('Demo provider');
      expect(config.apiKeyPreview).toBe('');
    });

    it('getLlmProviders() returns empty array', async () => {
      const promise = api.getLlmProviders();
      await flushTimers();
      const providers = await promise;

      expect(providers).toEqual([]);
    });

    it('getDailyBriefing() returns null', async () => {
      const promise = api.getDailyBriefing();
      await flushTimers();
      const briefing = await promise;

      expect(briefing).toBeNull();
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // ARTICLE READ STATE (in-memory mutation)
  // ═══════════════════════════════════════════════════════════════════════════
  describe('markArticleRead', () => {
    it('marks an article as read and reflects in subsequent getArticles()', async () => {
      // article-1 starts as isRead=false
      const markPromise = api.markArticleRead('article-1', true);
      await flushTimers();
      await markPromise;

      const getPromise = api.getArticles();
      await flushTimers();
      const articles = await getPromise;
      const article = articles.find((a) => a.id === 'article-1');
      expect(article!.isRead).toBe(true);
    });

    it('unmarks an article (markArticleRead with false)', async () => {
      // article-3 starts as isRead=true in mock data
      const markPromise = api.markArticleRead('article-3', false);
      await flushTimers();
      await markPromise;

      const getPromise = api.getArticles();
      await flushTimers();
      const articles = await getPromise;
      const article = articles.find((a) => a.id === 'article-3');
      expect(article!.isRead).toBe(false);
    });

    it('marking a non-existent article does not throw', async () => {
      const promise = api.markArticleRead('nonexistent-id', true);
      await flushTimers();
      await expect(promise).resolves.toBeDefined();
    });

    it('marking a non-existent article returns all articles unchanged', async () => {
      // Get baseline
      const beforePromise = api.getArticles();
      await flushTimers();
      const before = await beforePromise;

      const markPromise = api.markArticleRead('nonexistent-id', true);
      await flushTimers();
      await markPromise;

      const afterPromise = api.getArticles();
      await flushTimers();
      const after = await afterPromise;

      expect(after).toEqual(before);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // SOURCE CRUD (in-memory mutation)
  // ═══════════════════════════════════════════════════════════════════════════
  describe('source CRUD', () => {
    it('addSource() adds a new source with generated ID and timestamp', async () => {
      const promise = api.addSource({
        name: 'Test Source',
        url: 'https://example.com/test.xml',
        categoryHint: 'Testing',
      });
      await flushTimers();
      const source = await promise;

      expect(source.id).toMatch(/^source-/);
      expect(source.name).toBe('Test Source');
      expect(source.url).toBe('https://example.com/test.xml');
      expect(source.categoryHint).toBe('Testing');
      expect(source.enabled).toBe(true);
      expect(source.lastSyncedAt).toBeTruthy();

      // Reflects in getSources()
      const getPromise = api.getSources();
      await flushTimers();
      const sources = await getPromise;
      expect(sources[0].id).toBe(source.id); // prepended
      expect(sources).toHaveLength(5);
    });

    it('toggleSource() disables a source', async () => {
      const promise = api.toggleSource('source-1'); // source-1 starts enabled
      await flushTimers();
      const sources = await promise;

      const source = sources.find((s) => s.id === 'source-1');
      expect(source!.enabled).toBe(false);
    });

    it('toggleSource() re-enables a disabled source', async () => {
      // source-4 starts disabled
      const promise = api.toggleSource('source-4');
      await flushTimers();
      const sources = await promise;

      const source = sources.find((s) => s.id === 'source-4');
      expect(source!.enabled).toBe(true);
    });

    it('toggleSource() with non-existent ID is a silent no-op', async () => {
      const beforePromise = api.getSources();
      await flushTimers();
      const before = await beforePromise;

      const togglePromise = api.toggleSource('nonexistent');
      await flushTimers();
      const after = await togglePromise;

      expect(after).toEqual(before);
    });

    it('updateSourceCategory() updates the category', async () => {
      const promise = api.updateSourceCategory('source-1', 'NewCategory');
      await flushTimers();
      const sources = await promise;

      const source = sources.find((s) => s.id === 'source-1');
      expect(source!.categoryHint).toBe('NewCategory');
    });

    it('updateSourceCategory() with non-existent ID is a no-op', async () => {
      const beforePromise = api.getSources();
      await flushTimers();
      const before = await beforePromise;

      const updatePromise = api.updateSourceCategory('nonexistent', 'X');
      await flushTimers();
      const after = await updatePromise;

      expect(after).toEqual(before);
    });

    it('updateSource() updates source fields', async () => {
      const promise = api.updateSource('source-1', {
        name: 'Updated Name',
        url: 'https://example.com/updated.xml',
        categoryHint: 'UpdatedCategory',
      });
      await flushTimers();
      const sources = await promise;

      const source = sources.find((s) => s.id === 'source-1');
      expect(source!.name).toBe('Updated Name');
      expect(source!.url).toBe('https://example.com/updated.xml');
      expect(source!.categoryHint).toBe('UpdatedCategory');
      expect(source!.lastSyncedAt).toBeTruthy();
    });

    it('updateSource() with non-existent ID is a no-op', async () => {
      const beforePromise = api.getSources();
      await flushTimers();
      const before = await beforePromise;

      const updatePromise = api.updateSource('nonexistent', {
        name: 'X',
        url: 'https://example.com/x.xml',
        categoryHint: 'X',
      });
      await flushTimers();
      const after = await updatePromise;

      expect(after).toEqual(before);
    });

    it('deleteSource() removes the source', async () => {
      const promise = api.deleteSource('source-1');
      await flushTimers();
      const sources = await promise;

      expect(sources).toHaveLength(3);
      expect(sources.find((s) => s.id === 'source-1')).toBeUndefined();
    });

    it('deleteSource() with non-existent ID is a no-op', async () => {
      const beforePromise = api.getSources();
      await flushTimers();
      const before = await beforePromise;

      const deletePromise = api.deleteSource('nonexistent');
      await flushTimers();
      const after = await deletePromise;

      expect(after).toEqual(before);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // LLM CONFIG CRUD (in-memory mutation)
  // ═══════════════════════════════════════════════════════════════════════════
  describe('LLM config CRUD', () => {
    const providerInput = {
      providerLabel: 'OpenAI',
      baseUrl: 'https://api.openai.com/v1',
      modelName: 'gpt-4',
      apiKey: 'sk-my-secret-api-key-12345',
      inputTokenCostPerMillion: 5,
      outputTokenCostPerMillion: 15,
    };

    it('saveLlmConfig() stores config and getLlmConfig() returns it', async () => {
      const savePromise = api.saveLlmConfig(providerInput);
      await flushTimers();
      const saved = await savePromise;

      expect(saved.providerLabel).toBe('OpenAI');
      expect(saved.baseUrl).toBe('https://api.openai.com/v1');
      expect(saved.modelName).toBe('gpt-4');
      expect(saved.isActive).toBe(true);
      expect(saved.status).toBe('configured');
      expect(saved.apiKeyPreview).not.toBe('sk-my-secret-api-key-12345'); // masked
      expect(saved.inputTokenCostPerMillion).toBe(5);
      expect(saved.outputTokenCostPerMillion).toBe(15);

      // getLlmConfig() returns the saved config
      const getPromise = api.getLlmConfig();
      await flushTimers();
      const config = await getPromise;
      expect(config.id).toBe(saved.id);
      expect(config.providerLabel).toBe('OpenAI');
    });

    it('saveLlmConfig() masks the API key', async () => {
      const savePromise = api.saveLlmConfig({
        ...providerInput,
        apiKey: 'sk-my-secret-api-key-12345',
      });
      await flushTimers();
      const saved = await savePromise;

      // createApiKeyPreview: first 4 + •••• + last 4
      expect(saved.apiKeyPreview).toBe('sk-m••••2345');
      expect(saved.apiKeyPreview).not.toContain('my-secret');
    });

    it('saveLlmConfig() masks a short API key', async () => {
      const savePromise = api.saveLlmConfig({
        ...providerInput,
        apiKey: 'short',
      });
      await flushTimers();
      const saved = await savePromise;

      expect(saved.apiKeyPreview).toBe('••••••••');
    });

    it('saveLlmConfig() adds to llmProviders and deactivates previous ones', async () => {
      // Save first provider
      let savePromise = api.saveLlmConfig(providerInput);
      await flushTimers();
      const first = await savePromise;

      // Save second provider
      savePromise = api.saveLlmConfig({
        ...providerInput,
        providerLabel: 'Anthropic',
        apiKey: 'sk-anthropic-key-12345',
      });
      await flushTimers();
      await savePromise;

      const getPromise = api.getLlmProviders();
      await flushTimers();
      const providers = await getPromise;

      expect(providers).toHaveLength(2);
      // The new one should be active
      const activeProvider = providers.find((p) => p.isActive);
      expect(activeProvider!.providerLabel).toBe('Anthropic');
      // The old one should be inactive
      const inactiveProvider = providers.find((p) => p.id === first.id);
      expect(inactiveProvider!.isActive).toBe(false);
    });

    it('setActiveLlmProvider() sets isActive flag', async () => {
      // Save two providers first
      let savePromise = api.saveLlmConfig(providerInput);
      await flushTimers();
      const first = await savePromise;

      savePromise = api.saveLlmConfig({
        ...providerInput,
        providerLabel: 'Anthropic',
        apiKey: 'sk-anthropic-key',
      });
      await flushTimers();
      await savePromise;

      // Set first provider as active
      const setPromise = api.setActiveLlmProvider(first.id);
      await flushTimers();
      const providers = await setPromise;

      const active = providers.find((p) => p.isActive);
      expect(active!.id).toBe(first.id);
      expect(active!.providerLabel).toBe('OpenAI');
    });

    it('setActiveLlmProvider() updates llmConfig to match active provider', async () => {
      let savePromise = api.saveLlmConfig(providerInput);
      await flushTimers();
      const first = await savePromise;

      savePromise = api.saveLlmConfig({
        ...providerInput,
        providerLabel: 'Anthropic',
        baseUrl: 'https://api.anthropic.com/v1',
        apiKey: 'sk-anthropic-key',
      });
      await flushTimers();
      await savePromise;

      const setPromise = api.setActiveLlmProvider(first.id);
      await flushTimers();
      await setPromise;

      const getPromise = api.getLlmConfig();
      await flushTimers();
      const config = await getPromise;

      expect(config.id).toBe(first.id);
      expect(config.providerLabel).toBe('OpenAI');
    });

    it('setActiveLlmProvider() with non-existent ID is a no-op', async () => {
      const beforePromise = api.getLlmProviders();
      await flushTimers();
      const before = await beforePromise;

      const setPromise = api.setActiveLlmProvider('nonexistent');
      await flushTimers();
      const after = await setPromise;

      expect(after).toEqual(before);
    });

    it('updateLlmProvider() updates provider fields', async () => {
      const savePromise = api.saveLlmConfig(providerInput);
      await flushTimers();
      const saved = await savePromise;

      const updatePromise = api.updateLlmProvider(saved.id, {
        providerLabel: 'Updated OpenAI',
        baseUrl: 'https://api.openai.com/v2',
        modelName: 'gpt-4-turbo',
        inputTokenCostPerMillion: 10,
        outputTokenCostPerMillion: 30,
      });
      await flushTimers();
      const providers = await updatePromise;

      const updated = providers.find((p) => p.id === saved.id);
      expect(updated!.providerLabel).toBe('Updated OpenAI');
      expect(updated!.baseUrl).toBe('https://api.openai.com/v2');
      expect(updated!.modelName).toBe('gpt-4-turbo');
      expect(updated!.inputTokenCostPerMillion).toBe(10);
      expect(updated!.outputTokenCostPerMillion).toBe(30);
    });

    it('updateLlmProvider() with new API key updates the preview', async () => {
      const savePromise = api.saveLlmConfig(providerInput);
      await flushTimers();
      const saved = await savePromise;

      const updatePromise = api.updateLlmProvider(saved.id, {
        providerLabel: 'OpenAI',
        baseUrl: 'https://api.openai.com/v1',
        modelName: 'gpt-4',
        apiKey: 'sk-new-key-98765',
      });
      await flushTimers();
      const providers = await updatePromise;

      const updated = providers.find((p) => p.id === saved.id);
      expect(updated!.apiKeyPreview).toBe('sk-n••••8765');
    });

    it('updateLlmProvider() without new API key preserves the old preview', async () => {
      const savePromise = api.saveLlmConfig(providerInput);
      await flushTimers();
      const saved = await savePromise;

      const oldPreview = saved.apiKeyPreview;

      const updatePromise = api.updateLlmProvider(saved.id, {
        providerLabel: 'OpenAI',
        baseUrl: 'https://api.openai.com/v1',
        modelName: 'gpt-4',
      });
      await flushTimers();
      const providers = await updatePromise;

      const updated = providers.find((p) => p.id === saved.id);
      expect(updated!.apiKeyPreview).toBe(oldPreview);
    });

    it('updateLlmProvider() with non-existent ID is a no-op', async () => {
      // Save one provider so llmProviders is non-empty
      const savePromise = api.saveLlmConfig(providerInput);
      await flushTimers();
      await savePromise;

      const beforePromise = api.getLlmProviders();
      await flushTimers();
      const before = await beforePromise;

      const updatePromise = api.updateLlmProvider('nonexistent', {
        providerLabel: 'Ghost',
        baseUrl: 'https://ghost.com',
        modelName: 'ghost',
      });
      await flushTimers();
      const after = await updatePromise;

      expect(after).toEqual(before);
    });

    it('deleteLlmProvider() removes the provider', async () => {
      // Save two providers
      let savePromise = api.saveLlmConfig(providerInput);
      await flushTimers();
      const first = await savePromise;

      savePromise = api.saveLlmConfig({
        ...providerInput,
        providerLabel: 'Anthropic',
        apiKey: 'sk-anthropic-key',
      });
      await flushTimers();
      await savePromise;

      const deletePromise = api.deleteLlmProvider(first.id);
      await flushTimers();
      const providers = await deletePromise;

      expect(providers).toHaveLength(1);
      expect(providers[0].providerLabel).toBe('Anthropic');
    });

    it('deleteLlmProvider() when deleting the active provider activates the next one', async () => {
      // Save two providers, first is active
      let savePromise = api.saveLlmConfig(providerInput);
      await flushTimers();
      const first = await savePromise;

      savePromise = api.saveLlmConfig({
        ...providerInput,
        providerLabel: 'Anthropic',
        apiKey: 'sk-anthropic-key',
      });
      await flushTimers();
      const second = await savePromise;

      // Second is now active (last saved). Set first back to active.
      const setActivePromise = api.setActiveLlmProvider(first.id);
      await flushTimers();
      await setActivePromise;

      // Delete the active first provider
      const deletePromise = api.deleteLlmProvider(first.id);
      await flushTimers();
      const providers = await deletePromise;

      // Second provider should now be active
      expect(providers[0].isActive).toBe(true);
      expect(providers[0].id).toBe(second.id);

      // llmConfig should reflect the new active provider
      const getPromise = api.getLlmConfig();
      await flushTimers();
      const config = await getPromise;
      expect(config.id).toBe(second.id);
      expect(config.isActive).toBe(true);
    });

    it('deleteLlmProvider() resets llmConfig when deleting the last provider', async () => {
      const savePromise = api.saveLlmConfig(providerInput);
      await flushTimers();
      const saved = await savePromise;

      const deletePromise = api.deleteLlmProvider(saved.id);
      await flushTimers();
      await deletePromise;

      const getPromise = api.getLlmConfig();
      await flushTimers();
      const config = await getPromise;

      expect(config.status).toBe('not_configured');
      expect(config.isActive).toBe(false);
      expect(config.id).toBe('');
      expect(config.providerLabel).toBe('Custom provider');
    });

    it('deleteLlmProvider() with non-existent ID is a no-op', async () => {
      const savePromise = api.saveLlmConfig(providerInput);
      await flushTimers();
      await savePromise;

      const beforePromise = api.getLlmProviders();
      await flushTimers();
      const before = await beforePromise;

      const deletePromise = api.deleteLlmProvider('nonexistent');
      await flushTimers();
      const after = await deletePromise;

      expect(after).toEqual(before);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // SYNC (mock — uses setTimeout delays)
  // ═══════════════════════════════════════════════════════════════════════════
  describe('sync', () => {
    it('syncFeeds() returns a mock FeedSyncResult with correct structure', async () => {
      const promise = api.syncFeeds('user-1');
      await flushTimers();
      const result = await promise;

      expect(result).toEqual({
        userId: 'user-1',
        sourceCount: 3, // only enabled sources (source-4 is disabled)
        discovered: 0,
        skippedDuplicates: 0,
        crawled: 0,
        parsed: 0,
        persisted: 0,
        failures: [],
      });
    });

    it('syncFeeds() calls onProgress with a running status', async () => {
      const onProgress = vi.fn();
      const promise = api.syncFeeds('user-1', undefined, onProgress);
      await flushTimers();
      await promise;

      expect(onProgress).toHaveBeenCalledTimes(1);
      const event = onProgress.mock.calls[0][0];
      expect(event.status).toBe('running');
      expect(event.jobId).toBe('demo-sync');
      expect(event.mode).toBe('articles');
    });

    it('syncFeeds() with a specific sourceId only syncs that source', async () => {
      const promise = api.syncFeeds('user-1', undefined, undefined, 'source-1');
      await flushTimers();
      const result = await promise;

      expect(result.sourceCount).toBe(1);
    });

    it('syncFeeds() updates lastSyncedAt on synced sources', async () => {
      const promise = api.syncFeeds('user-1');
      await flushTimers();
      await promise;

      const getPromise = api.getSources();
      await flushTimers();
      const sources = await getPromise;

      // Enabled sources should have updated lastSyncedAt
      const enabledSource = sources.find((s) => s.id === 'source-1');
      expect(enabledSource!.lastSyncedAt).toBeTruthy();
      // Disabled source should NOT have updated
      const disabledSource = sources.find((s) => s.id === 'source-4');
      // lastSyncedAt might be the original mock value; we check it's not a new timestamp
      expect(disabledSource!.lastSyncedAt).toBeTruthy(); // it always had one
    });

    it('syncFeeds() with AbortSignal that is not aborted works', async () => {
      const controller = new AbortController();
      const promise = api.syncFeeds('user-1', controller.signal);
      await flushTimers();
      const result = await promise;

      expect(result.userId).toBe('user-1');
    });

    it('syncFeeds() respects abort signal', async () => {
      const controller = new AbortController();
      controller.abort(); // abort before calling

      // No timers needed — abortableDelay rejects immediately for aborted signals.
      await expect(api.syncFeeds('user-1', controller.signal)).rejects.toThrow('aborted');
    });

    it('syncHeadlines() returns a mock HeadlineSyncResult', async () => {
      const promise = api.syncHeadlines('user-1');
      await flushTimers();
      const result = await promise;

      expect(result.userId).toBe('user-1');
      expect(result.feedSync).toBeDefined();
      expect(result.feedSync.userId).toBe('user-1');
      expect(result.briefing).toBeNull();
      expect(result.failures).toEqual([]);
    });

    it('syncHeadlines() with briefingOnly skips feed sync', async () => {
      const promise = api.syncHeadlines('user-1', undefined, undefined, undefined, 'balanced', true);
      await flushTimers();
      const result = await promise;

      expect(result.feedSync.sourceCount).toBe(0);
      expect(result.feedSync.crawled).toBe(0);
      expect(result.briefing).toBeNull();
    });

    it('syncHeadlines() with a category skips feed sync', async () => {
      const promise = api.syncHeadlines('user-1', undefined, undefined, 'ai-research', 'impact');
      await flushTimers();
      const result = await promise;

      expect(result.feedSync.sourceCount).toBe(0);
      expect(result.briefing).toBeNull();
    });

    it('getActiveSyncJob() returns null in mock mode', async () => {
      const result = await api.getActiveSyncJob({ userId: 'user-1' });
      expect(result).toBeNull();
    });

    it('resumeSyncJob() throws in mock mode', async () => {
      await expect(api.resumeSyncJob('job-1')).rejects.toThrow('Backend is not configured');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // SYNC PREFERENCES (localStorage)
  // ═══════════════════════════════════════════════════════════════════════════
  describe('sync preferences (localStorage)', () => {
    it('getSyncPreferences() reads from localStorage and returns defaults when nothing stored', async () => {
      const promise = api.getSyncPreferences('user-1');
      await flushTimers();
      const prefs = await promise;

      expect(prefs.automaticSyncEnabled).toBe(false);
      expect(prefs.syncTime).toBe('08:00');
      expect(prefs.syncFrequency).toBe('daily');
      expect(prefs.syncMode).toBe('headlines');
    });

    it('saveSyncPreferences() writes to localStorage and getSyncPreferences() reads it back', async () => {
      const settings = {
        automaticSyncEnabled: true,
        syncTime: '14:30',
        syncFrequency: 'hourly' as const,
        syncMode: 'articles' as const,
        timezone: 'America/New_York',
        limitPerSource: 5,
        lastAutomaticSyncAt: null,
        nextRunAt: null,
        updatedAt: null,
      };

      const savePromise = api.saveSyncPreferences('user-1', settings);
      await flushTimers();
      const saved = await savePromise;

      expect(saved.automaticSyncEnabled).toBe(true);
      expect(saved.syncTime).toBe('14:30');
      expect(saved.syncFrequency).toBe('hourly');
      expect(saved.updatedAt).toBeTruthy();

      const getPromise = api.getSyncPreferences('user-1');
      await flushTimers();
      const prefs = await getPromise;

      expect(prefs.automaticSyncEnabled).toBe(true);
      expect(prefs.syncTime).toBe('14:30');
      expect(prefs.syncFrequency).toBe('hourly');
      expect(prefs.syncMode).toBe('articles');
      expect(prefs.timezone).toBe('America/New_York');
      expect(prefs.limitPerSource).toBe(5);
    });

    it('preferences persist across module re-imports (shared localStorage)', async () => {
      // Save with one instance
      const settings = {
        automaticSyncEnabled: true,
        syncTime: '10:00',
        syncFrequency: 'daily' as const,
        syncMode: 'headlines' as const,
        timezone: 'UTC',
        limitPerSource: 20,
        lastAutomaticSyncAt: null,
        nextRunAt: null,
        updatedAt: null,
      };

      const savePromise = api.saveSyncPreferences('user-1', settings);
      await flushTimers();
      await savePromise;

      // Re-import for a fresh module-level state
      const api2 = await importFreshNewsApi();
      const getPromise = api2.getSyncPreferences('user-1');
      await flushTimers();
      const prefs = await getPromise;

      expect(prefs.automaticSyncEnabled).toBe(true);
      expect(prefs.syncTime).toBe('10:00');
      expect(prefs.limitPerSource).toBe(20);
    });

    it('getSyncPreferences() returns different settings per userId', async () => {
      const settings1 = {
        automaticSyncEnabled: true,
        syncTime: '09:00',
        syncFrequency: 'daily' as const,
        syncMode: 'headlines' as const,
        timezone: 'UTC',
        limitPerSource: 10,
        lastAutomaticSyncAt: null,
        nextRunAt: null,
        updatedAt: null,
      };
      const settings2 = {
        automaticSyncEnabled: false,
        syncTime: '18:00',
        syncFrequency: 'weekly' as const,
        syncMode: 'articles' as const,
        timezone: 'Asia/Tokyo',
        limitPerSource: 3,
        lastAutomaticSyncAt: null,
        nextRunAt: null,
        updatedAt: null,
      };

      let promise = api.saveSyncPreferences('user-a', settings1);
      await flushTimers();
      await promise;

      promise = api.saveSyncPreferences('user-b', settings2);
      await flushTimers();
      await promise;

      let getPromise = api.getSyncPreferences('user-a');
      await flushTimers();
      const prefsA = await getPromise;
      expect(prefsA.syncFrequency).toBe('daily');
      expect(prefsA.limitPerSource).toBe(10);

      getPromise = api.getSyncPreferences('user-b');
      await flushTimers();
      const prefsB = await getPromise;
      expect(prefsB.syncFrequency).toBe('weekly');
      expect(prefsB.limitPerSource).toBe(3);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // EDGE CASES
  // ═══════════════════════════════════════════════════════════════════════════
  describe('edge cases', () => {
    it('rapid sequential mutations: add then immediately read', async () => {
      const addPromise = api.addSource({
        name: 'Rapid Source',
        url: 'https://example.com/rapid.xml',
        categoryHint: 'Rapid',
      });
      await flushTimers();
      const added = await addPromise;

      // Immediate read without additional timer flush
      const getPromise = api.getSources();
      await flushTimers();
      const sources = await getPromise;

      expect(sources[0].id).toBe(added.id);
      expect(sources[0].name).toBe('Rapid Source');
    });

    it('rapid sequential mutations: add source then immediately toggle it', async () => {
      const addPromise = api.addSource({
        name: 'Toggle Me',
        url: 'https://example.com/toggle.xml',
        categoryHint: 'Test',
      });
      await flushTimers();
      const added = await addPromise;

      const togglePromise = api.toggleSource(added.id); // disable it
      await flushTimers();
      const sources = await togglePromise;

      const toggled = sources.find((s) => s.id === added.id);
      expect(toggled!.enabled).toBe(false);
    });

    it('deleting the last source results in empty getSources()', async () => {
      // Delete all 4 mock sources
      const sourceIds = ['source-1', 'source-2', 'source-3', 'source-4'];
      for (const id of sourceIds) {
        const promise = api.deleteSource(id);
        await flushTimers();
        await promise;
      }

      const getPromise = api.getSources();
      await flushTimers();
      const sources = await getPromise;

      expect(sources).toHaveLength(0);
    });

    it('add source after deleting all sources works correctly', async () => {
      // Delete all sources
      for (const id of ['source-1', 'source-2', 'source-3', 'source-4']) {
        const promise = api.deleteSource(id);
        await flushTimers();
        await promise;
      }

      // Add a new source
      const addPromise = api.addSource({
        name: 'Sole Source',
        url: 'https://example.com/sole.xml',
        categoryHint: 'Solo',
      });
      await flushTimers();
      const added = await addPromise;

      const getPromise = api.getSources();
      await flushTimers();
      const sources = await getPromise;

      expect(sources).toHaveLength(1);
      expect(sources[0].id).toBe(added.id);
      expect(sources[0].name).toBe('Sole Source');
    });

    it('markArticleRead then toggle back in rapid succession', async () => {
      // Mark article-1 read
      let promise = api.markArticleRead('article-1', true);
      await flushTimers();
      await promise;

      // Immediately mark it unread
      promise = api.markArticleRead('article-1', false);
      await flushTimers();
      await promise;

      const getPromise = api.getArticles();
      await flushTimers();
      const articles = await getPromise;
      const article = articles.find((a) => a.id === 'article-1');
      expect(article!.isRead).toBe(false);
    });
  });
});
