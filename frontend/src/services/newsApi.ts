import { mockArticles, mockSources } from '../data/mockNews';
import type {
  Article,
  BriefingFocus,
  DailyBriefing,
  FeedSyncResult,
  HeadlineSyncResult,
  LlmProviderConfig,
  LlmProviderInput,
  LlmProviderUpdateInput,
  LlmProviderStats,
  NewSourceInput,
  ProfileSyncSettings,
  RssSource,
  ScoreComponent,
  ScoreInputs,
  ScoreReasoning,
  StoryScore,
  SyncProgressEvent,
} from '../types/news';
import { backendApiUrl, callRpc, isSupabaseConfigured, supabase } from './supabaseClient';

const delay = (milliseconds = 180) =>
  new Promise((resolve) => {
    window.setTimeout(resolve, milliseconds);
  });

const abortableDelay = (milliseconds: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('The operation was aborted.', 'AbortError'));
      return;
    }

    const timeoutId = window.setTimeout(() => {
      signal?.removeEventListener('abort', abortHandler);
      resolve();
    }, milliseconds);
    const abortHandler = () => {
      window.clearTimeout(timeoutId);
      reject(new DOMException('The operation was aborted.', 'AbortError'));
    };

    signal?.addEventListener('abort', abortHandler, { once: true });
  });

let articles = [...mockArticles];
let sources = [...mockSources];
let llmConfig: LlmProviderConfig = {
  id: '',
  providerLabel: 'Demo provider',
  baseUrl: '',
  modelName: '',
  apiKeyPreview: '',
  inputTokenCostPerMillion: null,
  outputTokenCostPerMillion: null,
  isActive: false,
  status: 'not_configured',
  updatedAt: null,
};
let llmProviders: LlmProviderConfig[] = [];
let syncSettings: ProfileSyncSettings = {
  automaticSyncEnabled: false,
  syncTime: '08:00',
  syncFrequency: 'daily',
  syncMode: 'headlines',
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  limitPerSource: 10,
  lastAutomaticSyncAt: null,
  nextRunAt: null,
  updatedAt: null,
};

const normalizeStringArray = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(String).map((item) => item.trim()).filter(Boolean) : [];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const numberOrZero = (value: unknown): number => {
  const numberValue = Number(value);
  return Number.isFinite(numberValue) ? Math.max(0, Math.min(100, numberValue)) : 0;
};

const roundHalfToEven = (n: number): number => {
  const rounded = Math.round(n);
  // Banker's rounding: when exactly .5, round to nearest even
  if (Math.abs(n - rounded) === 0.5) {
    return rounded % 2 === 0 ? rounded : rounded - 1;
  }
  return rounded;
};

const mapRubricToDisplay = (rubricScore: number): number => {
  const clamped = Math.max(0, Math.min(5, rubricScore));
  if (clamped <= 1) return clamped * 10;
  if (clamped <= 2) return 10 + (clamped - 1) * 20;
  if (clamped <= 3) return 30 + (clamped - 2) * 20;
  if (clamped <= 4) return 50 + (clamped - 3) * 25;
  return 75 + (clamped - 4) * 25;
};

const averageScore = (scores: number[]): number => {
  const validScores = scores.filter((score) => Number.isFinite(score));
  return validScores.length === 0
    ? 0
    : Math.round(validScores.reduce((total, score) => total + score, 0) / validScores.length);
};

const normalizeScoreComponent = (value: unknown, isRubric = false): ScoreComponent => {
  const component = isRecord(value) ? value : {};
  const rawScore = Number(component.score);
  const displayScore = Number.isFinite(rawScore)
    ? (isRubric ? mapRubricToDisplay(rawScore) : rawScore)
    : 0;
  return {
    score: Math.max(0, Math.min(100, displayScore)),
    reasoning: String(component.reasoning ?? ''),
  };
};

const normalizeScoreInputs = (value: unknown): ScoreInputs | undefined => {
  if (!isRecord(value) || !isRecord(value.impact) || !isRecord(value.relevance)) {
    return undefined;
  }

  const impact = value.impact;
  const relevance = value.relevance;
  const themeAlignments = Array.isArray(relevance.themeAlignments ?? relevance.theme_alignments)
    ? (relevance.themeAlignments ?? relevance.theme_alignments) as unknown[]
    : [];

  return {
    impact: {
      scale: normalizeScoreComponent(impact.scale, true),
      severity: normalizeScoreComponent(impact.severity, true),
      ripple: normalizeScoreComponent(impact.ripple, true),
      stayingPower: normalizeScoreComponent(impact.stayingPower ?? impact.staying_power, true),
      surprise: normalizeScoreComponent(impact.surprise, true),
      confidence: normalizeScoreComponent(impact.confidence, true),
      urgency: normalizeScoreComponent(impact.urgency, true),
    },
    relevance: {
      themeAlignments: themeAlignments.map((alignment) => {
        const component = normalizeScoreComponent(alignment);
        return {
          ...component,
          theme: isRecord(alignment) ? String(alignment.theme ?? '') : '',
        };
      }),
      userSummaryAlignment: normalizeScoreComponent(relevance.userSummaryAlignment ?? relevance.user_summary_alignment),
    },
  };
};

const normalizeScoreReasoning = (value: unknown): ScoreReasoning | undefined => {
  if (!isRecord(value)) {
    return undefined;
  }

  return {
    impact: String(value.impact ?? ''),
    relevance: String(value.relevance ?? ''),
  };
};

const calculateScore = (score: StoryScore, scoreInputs?: ScoreInputs): StoryScore => {
  if (!scoreInputs) {
    return {
      impact: numberOrZero(score.impact),
      relevance: numberOrZero(score.relevance),
      novelty: numberOrZero(score.novelty),
      confidence: numberOrZero(score.confidence),
    };
  }

  const relevanceScores = [
    ...scoreInputs.relevance.themeAlignments.map((alignment) => alignment.score),
    scoreInputs.relevance.userSummaryAlignment.score,
  ];

  const { scale, severity, ripple, stayingPower, surprise, confidence, urgency } = scoreInputs.impact;
  const weightedImpact = roundHalfToEven(
    scale.score * 0.25 +
    severity.score * 0.25 +
    ripple.score * 0.15 +
    stayingPower.score * 0.15 +
    surprise.score * 0.10 +
    confidence.score * 0.05 +
    urgency.score * 0.05,
  );

  return {
    impact: numberOrZero(weightedImpact),
    relevance: relevanceScores.length > 0 ? averageScore(relevanceScores) : numberOrZero(score.relevance),
    novelty: scoreInputs.impact.surprise.score,
    confidence: scoreInputs.impact.confidence.score,
  };
};

type ArticlePayload = Article & {
  categories?: string[];
  category?: string;
  sourceCategory?: string;
  scoreInputs?: unknown;
  score_inputs?: unknown;
  scoreReasoning?: unknown;
  score_reasoning?: unknown;
};

type SourcePayload = Omit<RssSource, 'lastSyncedAt'> & {
  lastSyncedAt?: string | null;
  last_synced_at?: string | null;
};

const normalizeArticle = (article: ArticlePayload): Article => {
  const themes = normalizeStringArray(article.themes).length > 0
    ? normalizeStringArray(article.themes)
    : normalizeStringArray(article.categories ?? (article.category ? [article.category] : []));
  const scoreInputs = normalizeScoreInputs(article.scoreInputs ?? article.score_inputs);
  const scoreReasoning = normalizeScoreReasoning(article.scoreReasoning ?? article.score_reasoning);

  return {
    ...article,
    sourceCategory: article.sourceCategory ?? '',
    themes,
    score: calculateScore(article.score, scoreInputs),
    scoreInputs,
    scoreReasoning,
  };
};

const normalizeSource = (source: SourcePayload): RssSource => ({
  ...source,
  categoryHint: source.categoryHint ?? '',
  lastSyncedAt: source.lastSyncedAt ?? source.last_synced_at ?? null,
});

const syncSettingsStorageKey = (userId: string) => `signal-desk-sync-settings-${userId}`;

const normalizeSyncSettings = (settings: Partial<ProfileSyncSettings> | null | undefined): ProfileSyncSettings => ({
  automaticSyncEnabled: settings?.automaticSyncEnabled ?? false,
  syncTime: settings?.syncTime ?? '08:00',
  syncFrequency: settings?.syncFrequency ?? 'daily',
  syncMode: settings?.syncMode ?? 'headlines',
  timezone: settings?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC',
  limitPerSource: settings?.limitPerSource ?? 10,
  lastAutomaticSyncAt: settings?.lastAutomaticSyncAt ?? null,
  nextRunAt: settings?.nextRunAt ?? null,
  updatedAt: settings?.updatedAt ?? null,
});

const getStoredSyncSettings = (userId: string): ProfileSyncSettings => {
  const storedSettings = window.localStorage.getItem(syncSettingsStorageKey(userId));

  if (!storedSettings) {
    return syncSettings;
  }

  try {
    return normalizeSyncSettings(JSON.parse(storedSettings) as Partial<ProfileSyncSettings>);
  } catch {
    window.localStorage.removeItem(syncSettingsStorageKey(userId));
    return syncSettings;
  }
};

const emptyLlmStats = {
  totalRequests: 0,
  successfulRequests: 0,
  failedRequests: 0,
  inputTokens: 0,
  outputTokens: 0,
  totalTokens: 0,
  averageLatencyMs: 0,
  lastUsedAt: null,
  firstUsedAt: null,
  activeUsageDays: 0,
  articleParseRequests: 0,
  briefingRequests: 0,
};

const nullablePositiveNumber = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const numberValue = Number(value);
  return Number.isFinite(numberValue) && numberValue >= 0 ? numberValue : null;
};

const normalizeLlmProvider = (provider: Partial<LlmProviderConfig>): LlmProviderConfig => ({
  id: provider.id ?? '',
  providerLabel: provider.providerLabel ?? 'Custom provider',
  baseUrl: provider.baseUrl ?? '',
  modelName: provider.modelName ?? '',
  apiKeyPreview: provider.apiKeyPreview ?? '',
  inputTokenCostPerMillion: nullablePositiveNumber(provider.inputTokenCostPerMillion),
  outputTokenCostPerMillion: nullablePositiveNumber(provider.outputTokenCostPerMillion),
  isActive: provider.isActive ?? provider.status === 'configured',
  status: provider.status ?? (provider.baseUrl && provider.modelName ? 'configured' : 'not_configured'),
  updatedAt: provider.updatedAt ?? null,
  stats: provider.stats ?? emptyLlmStats,
});

const providerFromCredentialRow = (row: Record<string, unknown>, fallbackActive: boolean) =>
  normalizeLlmProvider({
    id: String(row.id ?? ''),
    providerLabel: String(row.provider_label ?? 'Custom provider'),
    baseUrl: String(row.base_url ?? ''),
    modelName: String(row.model ?? ''),
    apiKeyPreview: String(row.masked_api_key ?? ''),
    inputTokenCostPerMillion: nullablePositiveNumber(row.input_token_cost_per_million),
    outputTokenCostPerMillion: nullablePositiveNumber(row.output_token_cost_per_million),
    isActive: typeof row.is_active === 'boolean' ? row.is_active : fallbackActive,
    status: 'configured',
    updatedAt: row.updated_at ? String(row.updated_at) : null,
  });

type LlmUsageEventRow = {
  llm_credential_id: string | null;
  provider_label: string | null;
  base_url: string | null;
  model: string | null;
  operation: string | null;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  total_tokens: number | null;
  latency_ms: number | null;
  success: boolean | null;
  created_at: string | null;
};

const normalizeEndpoint = (value: string | null | undefined) => (value ?? '').trim().replace(/\/+$/, '');

const toNumber = (value: number | null | undefined) => (typeof value === 'number' && Number.isFinite(value) ? value : 0);

const buildLlmStats = (events: LlmUsageEventRow[]): LlmProviderStats => {
  const totalRequests = events.length;
  const successfulRequests = events.filter((event) => event.success === true).length;
  const failedRequests = events.filter((event) => event.success === false).length;
  const latencySamples = events.map((event) => toNumber(event.latency_ms));
  const latencyTotal = latencySamples.reduce((sum, value) => sum + value, 0);
  const inputTokens = events.reduce((sum, event) => sum + toNumber(event.prompt_tokens), 0);
  const outputTokens = events.reduce((sum, event) => sum + toNumber(event.completion_tokens), 0);
  const usageDays = new Set(events.map((event) => event.created_at?.slice(0, 10)).filter(Boolean));

  return {
    totalRequests,
    successfulRequests,
    failedRequests,
    inputTokens,
    outputTokens,
    totalTokens: events.reduce((sum, event) => {
      const totalTokens = toNumber(event.total_tokens);
      return sum + (totalTokens || toNumber(event.prompt_tokens) + toNumber(event.completion_tokens));
    }, 0),
    averageLatencyMs: totalRequests ? Math.round(latencyTotal / totalRequests) : 0,
    lastUsedAt: events.reduce<string | null>((latest, event) => {
      if (!event.created_at) {
        return latest;
      }

      return !latest || event.created_at > latest ? event.created_at : latest;
    }, null),
    firstUsedAt: events.reduce<string | null>((earliest, event) => {
      if (!event.created_at) {
        return earliest;
      }

      return !earliest || event.created_at < earliest ? event.created_at : earliest;
    }, null),
    activeUsageDays: usageDays.size,
    articleParseRequests: events.filter((event) => event.operation === 'article_parse').length,
    briefingRequests: events.filter((event) => event.operation === 'daily_briefing').length,
  };
};

const eventMatchesProvider = (event: LlmUsageEventRow, provider: LlmProviderConfig) => {
  const providerLabel = provider.providerLabel.trim();
  const sameCredential = event.llm_credential_id && provider.id && event.llm_credential_id === provider.id;
  const eventProviderLabel = (event.provider_label ?? '').trim();
  const sameLabel = eventProviderLabel.length > 0 && eventProviderLabel === providerLabel;
  const sameEndpointAndModel =
    normalizeEndpoint(event.base_url) === normalizeEndpoint(provider.baseUrl) &&
    (event.model ?? '').trim() === provider.modelName.trim();

  return Boolean(sameCredential) || (!event.llm_credential_id && (sameLabel || sameEndpointAndModel));
};

const withLlmUsageStats = async (providers: LlmProviderConfig[]): Promise<LlmProviderConfig[]> => {
  if (!supabase || providers.length === 0) {
    return providers;
  }

  const { data, error } = await supabase
    .from('llm_usage_events')
    .select('llm_credential_id,provider_label,base_url,model,operation,prompt_tokens,completion_tokens,total_tokens,latency_ms,success,created_at')
    .order('created_at', { ascending: false });

  if (error) {
    return providers;
  }

  const events = (data ?? []) as LlmUsageEventRow[];
  return providers.map((provider) => ({
    ...provider,
    stats: buildLlmStats(events.filter((event) => eventMatchesProvider(event, provider))),
  }));
};

const getCredentialRows = async () => {
  if (!supabase) {
    return [];
  }

  const withActive = await supabase
    .from('user_llm_credentials')
    .select('id,provider_label,base_url,model,masked_api_key,input_token_cost_per_million,output_token_cost_per_million,is_active,updated_at')
    .order('created_at', { ascending: false });

  if (!withActive.error) {
    return (withActive.data ?? []).map((row, index) => providerFromCredentialRow(row, index === 0));
  }

  const withoutActive = await supabase
    .from('user_llm_credentials')
    .select('id,provider_label,base_url,model,masked_api_key,input_token_cost_per_million,output_token_cost_per_million,updated_at')
    .order('created_at', { ascending: false });

  if (withoutActive.error) {
    throw withoutActive.error;
  }

  return (withoutActive.data ?? []).map((row, index) => providerFromCredentialRow(row, index === 0));
};

const toFeedSyncResult = (payload: {
  user_id: string;
  source_count: number;
  discovered: number;
  skipped_duplicates: number;
  crawled: number;
  parsed: number;
  persisted: number;
  failures: string[];
}): FeedSyncResult => ({
  userId: payload.user_id,
  sourceCount: payload.source_count,
  discovered: payload.discovered,
  skippedDuplicates: payload.skipped_duplicates,
  crawled: payload.crawled,
  parsed: payload.parsed,
  persisted: payload.persisted,
  failures: payload.failures,
});

const toHeadlineSyncResult = (payload: {
  user_id: string;
  feed_sync: Parameters<typeof toFeedSyncResult>[0];
  briefing: DailyBriefing | null;
  failures: string[];
}): HeadlineSyncResult => ({
  userId: payload.user_id,
  feedSync: toFeedSyncResult(payload.feed_sync),
  briefing: payload.briefing,
  failures: payload.failures,
});

const pollSyncJob = async <Result>(
  jobId: string,
  signal: AbortSignal | undefined,
  onProgress: ((event: SyncProgressEvent) => void) | undefined,
): Promise<Result> => {
  const abortHandler = () => {
    fetch(`${backendApiUrl}/sync/jobs/${jobId}/cancel`, { method: 'POST' }).catch(() => undefined);
  };

  signal?.addEventListener('abort', abortHandler, { once: true });

  try {
    let cancelingConsecutivePolls = 0;

    while (true) {
      if (signal?.aborted) {
        throw new DOMException('The operation was aborted.', 'AbortError');
      }

      const statusResponse = await fetch(`${backendApiUrl}/sync/jobs/${jobId}`);
      if (!statusResponse.ok) {
        const errorBody = await statusResponse.json().catch(() => null);
        throw new Error(formatApiError(errorBody?.detail, 'Unable to read sync progress.'));
      }

      const event = (await statusResponse.json()) as SyncProgressEvent;
      onProgress?.(event);

      if (event.status === 'completed') {
        return event.result as Result;
      }

      if (event.status === 'failed') {
        throw new Error(event.message || 'Sync failed.');
      }

      if (event.status === 'canceled') {
        throw new DOMException('The operation was aborted.', 'AbortError');
      }

      if (event.status === 'canceling') {
        cancelingConsecutivePolls++;
        if (cancelingConsecutivePolls >= 15) {
          // Worker may be dead — treat stuck canceling as canceled
          throw new DOMException('The operation was aborted.', 'AbortError');
        }
      } else {
        cancelingConsecutivePolls = 0;
      }

      await abortableDelay(1000, signal);
    }
  } finally {
    signal?.removeEventListener('abort', abortHandler);
  }
};

const runSyncJob = async <Result>(
  endpoint: string,
  userId: string,
  signal: AbortSignal | undefined,
  onProgress: ((event: SyncProgressEvent) => void) | undefined,
  sourceId?: string,
  briefingCategory?: string,
  briefingFocus: BriefingFocus = 'balanced',
  briefingOnly = false,
): Promise<Result> => {
  const syncUserId = userId.trim();
  const response = await fetch(`${backendApiUrl}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      user_id: syncUserId,
      source_id: sourceId,
      briefing_category: briefingCategory?.trim() || null,
      briefing_focus: briefingFocus,
      briefing_only: briefingOnly,
      limit_per_source: 10,
    }),
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    throw new Error(formatApiError(errorBody?.detail, 'Unable to start sync.'));
  }

  const { jobId } = (await response.json()) as { jobId: string };

  return await pollSyncJob<Result>(jobId, signal, onProgress);
};

const formatApiError = (detail: unknown, fallback: string) => {
  if (typeof detail === 'string' && detail.trim()) {
    return detail;
  }

  if (Array.isArray(detail)) {
    return detail
      .map((item) => {
        if (typeof item === 'string') {
          return item;
        }

        if (item && typeof item === 'object' && 'msg' in item) {
          return String(item.msg);
        }

        return '';
      })
      .filter(Boolean)
      .join(' ')
      || fallback;
  }

  return fallback;
};

const createApiKeyPreview = (apiKey: string) => {
  const trimmedKey = apiKey.trim();

  if (trimmedKey.length <= 8) {
    return '••••••••';
  }

  return `${trimmedKey.slice(0, 4)}••••${trimmedKey.slice(-4)}`;
};

export const newsApi = {
  async getSyncPreferences(userId?: string): Promise<ProfileSyncSettings> {
    if (isSupabaseConfigured) {
      return normalizeSyncSettings(await callRpc<ProfileSyncSettings>('get_sync_preferences'));
    }

    await delay(80);
    syncSettings = userId ? getStoredSyncSettings(userId) : syncSettings;
    return syncSettings;
  },

  async saveSyncPreferences(userId: string | undefined, settings: ProfileSyncSettings): Promise<ProfileSyncSettings> {
    const normalizedSettings = normalizeSyncSettings(settings);

    if (isSupabaseConfigured) {
      return normalizeSyncSettings(await callRpc<ProfileSyncSettings>('save_sync_preferences', {
        p_enabled: normalizedSettings.automaticSyncEnabled,
        p_mode: normalizedSettings.syncMode,
        p_frequency: normalizedSettings.syncFrequency,
        p_sync_time: normalizedSettings.syncTime,
        p_timezone: normalizedSettings.timezone,
        p_limit_per_source: normalizedSettings.limitPerSource,
      }));
    }

    await delay(80);
    syncSettings = {
      ...normalizedSettings,
      updatedAt: new Date().toISOString(),
    };
    if (userId) {
      window.localStorage.setItem(syncSettingsStorageKey(userId), JSON.stringify(syncSettings));
    }
    return syncSettings;
  },

  async getArticles(): Promise<Article[]> {
    if (isSupabaseConfigured) {
      const nextArticles = await callRpc<Article[]>('list_articles');
      return nextArticles.map((article) => normalizeArticle(article));
    }

    await delay();
    return articles.map((article) => normalizeArticle(article));
  },

  async getSources(): Promise<RssSource[]> {
    if (isSupabaseConfigured) {
      const nextSources = await callRpc<RssSource[]>('list_feed_sources');
      return nextSources.map((source) => normalizeSource(source));
    }

    await delay();
    return sources.map((source) => normalizeSource(source));
  },

  async getLlmConfig(): Promise<LlmProviderConfig> {
    if (isSupabaseConfigured) {
      try {
        const provider = normalizeLlmProvider(await callRpc<LlmProviderConfig>('get_llm_provider_config'));
        const providersWithStats = await withLlmUsageStats([provider]);
        return providersWithStats[0] ?? provider;
      } catch {
        const providers = await getCredentialRows();
        const providersWithStats = await withLlmUsageStats(providers);
        return providersWithStats.find((provider) => provider.isActive) ?? providersWithStats[0] ?? llmConfig;
      }
    }

    await delay();
    return { ...llmConfig };
  },

  async getLlmProviders(): Promise<LlmProviderConfig[]> {
    if (isSupabaseConfigured) {
      try {
        const providers = await callRpc<LlmProviderConfig[]>('list_llm_provider_configs');
        return withLlmUsageStats(providers.map((provider) => normalizeLlmProvider(provider)));
      } catch {
        return withLlmUsageStats(await getCredentialRows());
      }
    }

    await delay();
    return [...llmProviders];
  },

  async getDailyBriefing(category?: string, focus: BriefingFocus = 'impact'): Promise<DailyBriefing | null> {
    if (isSupabaseConfigured) {
      return callRpc<DailyBriefing | null>('get_daily_briefing', {
        p_briefing_category: category?.trim() || '',
        p_briefing_focus: focus || 'impact',
      });
    }

    await delay();
    return null;
  },

  async saveLlmConfig(input: LlmProviderInput, userId?: string): Promise<LlmProviderConfig> {
    if (isSupabaseConfigured) {
      if (!userId) {
        throw new Error('Sign in before saving LLM settings.');
      }

      const response = await fetch(`${backendApiUrl}/llm/credentials`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: userId,
          provider_label: input.providerLabel.trim() || 'Custom provider',
          llm: {
            base_url: input.baseUrl.trim(),
            model: input.modelName.trim(),
            api_key: input.apiKey,
          },
          input_token_cost_per_million: input.inputTokenCostPerMillion ?? null,
          output_token_cost_per_million: input.outputTokenCostPerMillion ?? null,
        }),
      });

      if (!response.ok) {
        throw new Error('Unable to save LLM settings.');
      }

      const saved = await response.json();
      return normalizeLlmProvider({
        id: saved.id ?? '',
        providerLabel: saved.provider_label ?? (input.providerLabel.trim() || 'Custom provider'),
        baseUrl: saved.base_url ?? input.baseUrl.trim(),
        modelName: saved.model ?? input.modelName.trim(),
        apiKeyPreview: saved.masked_api_key ?? createApiKeyPreview(input.apiKey),
        inputTokenCostPerMillion: saved.input_token_cost_per_million ?? input.inputTokenCostPerMillion ?? null,
        outputTokenCostPerMillion: saved.output_token_cost_per_million ?? input.outputTokenCostPerMillion ?? null,
        isActive: saved.is_active ?? true,
        status: 'configured',
        updatedAt: new Date().toISOString(),
      });
    }

    await delay(140);
    llmConfig = {
      id: `llm-${crypto.randomUUID()}`,
      providerLabel: input.providerLabel.trim() || 'Demo provider',
      baseUrl: input.baseUrl.trim(),
      modelName: input.modelName.trim(),
      apiKeyPreview: createApiKeyPreview(input.apiKey),
      inputTokenCostPerMillion: input.inputTokenCostPerMillion ?? null,
      outputTokenCostPerMillion: input.outputTokenCostPerMillion ?? null,
      isActive: true,
      status: 'configured',
      updatedAt: new Date().toISOString(),
      stats: {
        totalRequests: 0,
        successfulRequests: 0,
        failedRequests: 0,
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        averageLatencyMs: 0,
        lastUsedAt: null,
        firstUsedAt: null,
        activeUsageDays: 0,
        articleParseRequests: 0,
        briefingRequests: 0,
      },
    };
    llmProviders = [llmConfig, ...llmProviders.map((provider) => ({ ...provider, isActive: false }))];

    return { ...llmConfig };
  },

  async setActiveLlmProvider(providerId: string): Promise<LlmProviderConfig[]> {
    if (isSupabaseConfigured) {
      return callRpc<LlmProviderConfig[]>('set_active_llm_provider', {
        p_credential_id: providerId,
      });
    }

    await delay(100);
    llmProviders = llmProviders.map((provider) => ({
      ...provider,
      isActive: provider.id === providerId,
    }));
    llmConfig = llmProviders.find((provider) => provider.isActive) ?? llmConfig;
    return [...llmProviders];
  },

  async updateLlmProvider(
    providerId: string,
    input: LlmProviderUpdateInput,
    userId?: string,
  ): Promise<LlmProviderConfig[]> {
    if (isSupabaseConfigured) {
      if (!userId) {
        throw new Error('Sign in before updating LLM settings.');
      }

      if (!input.apiKey?.trim()) {
        try {
          return await callRpc<LlmProviderConfig[]>('update_llm_provider', {
            p_credential_id: providerId,
            p_provider_label: input.providerLabel.trim() || 'Custom provider',
            p_base_url: input.baseUrl.trim(),
            p_model: input.modelName.trim(),
            p_input_token_cost_per_million: input.inputTokenCostPerMillion ?? null,
            p_output_token_cost_per_million: input.outputTokenCostPerMillion ?? null,
          });
        } catch {
          if (!supabase) {
            throw new Error('Unable to update LLM settings.');
          }

          const { error } = await supabase
            .from('user_llm_credentials')
            .update({
              provider_label: input.providerLabel.trim() || 'Custom provider',
              base_url: input.baseUrl.trim(),
              model: input.modelName.trim(),
              input_token_cost_per_million: input.inputTokenCostPerMillion ?? null,
              output_token_cost_per_million: input.outputTokenCostPerMillion ?? null,
              updated_at: new Date().toISOString(),
            })
            .eq('id', providerId);

          if (error) {
            throw error;
          }

          return this.getLlmProviders();
        }
      }

      const response = await fetch(`${backendApiUrl}/llm/credentials/${providerId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: userId,
          provider_label: input.providerLabel.trim() || 'Custom provider',
          base_url: input.baseUrl.trim(),
          model: input.modelName.trim(),
          api_key: input.apiKey?.trim() || null,
          input_token_cost_per_million: input.inputTokenCostPerMillion ?? null,
          output_token_cost_per_million: input.outputTokenCostPerMillion ?? null,
        }),
      });

      if (!response.ok) {
        throw new Error(
          response.status === 404
            ? 'The backend needs redeploying before API keys can be replaced.'
            : 'Unable to update LLM settings.',
        );
      }

      return this.getLlmProviders();
    }

    await delay(120);
    llmProviders = llmProviders.map((provider) =>
      provider.id === providerId
        ? normalizeLlmProvider({
            ...provider,
            providerLabel: input.providerLabel.trim() || 'Demo provider',
            baseUrl: input.baseUrl.trim(),
            modelName: input.modelName.trim(),
            apiKeyPreview: input.apiKey?.trim() ? createApiKeyPreview(input.apiKey) : provider.apiKeyPreview,
            inputTokenCostPerMillion: input.inputTokenCostPerMillion ?? null,
            outputTokenCostPerMillion: input.outputTokenCostPerMillion ?? null,
            updatedAt: new Date().toISOString(),
          })
        : provider,
    );
    llmConfig = llmProviders.find((provider) => provider.isActive) ?? llmConfig;
    return [...llmProviders];
  },

  async deleteLlmProvider(providerId: string, userId?: string): Promise<LlmProviderConfig[]> {
    if (isSupabaseConfigured) {
      if (!userId) {
        throw new Error('Sign in before deleting LLM settings.');
      }

      try {
        return await callRpc<LlmProviderConfig[]>('delete_llm_provider', {
          p_credential_id: providerId,
        });
      } catch {
        if (!supabase) {
          throw new Error('Unable to delete LLM settings.');
        }

        const currentProviders = await this.getLlmProviders();
        const deletedProvider = currentProviders.find((provider) => provider.id === providerId);
        const { error } = await supabase.from('user_llm_credentials').delete().eq('id', providerId);

        if (error) {
          throw error;
        }

        const remainingProviders = await this.getLlmProviders();
        if (deletedProvider?.isActive && remainingProviders.length > 0) {
          await callRpc<LlmProviderConfig[]>('set_active_llm_provider', {
            p_credential_id: remainingProviders[0].id,
          }).catch(() => undefined);
          return this.getLlmProviders();
        }

        return remainingProviders;
      }
    }

    await delay(100);
    const deletedProvider = llmProviders.find((provider) => provider.id === providerId);
    llmProviders = llmProviders.filter((provider) => provider.id !== providerId);
    if (deletedProvider?.isActive && llmProviders.length > 0) {
      llmProviders = llmProviders.map((provider, index) => ({
        ...provider,
        isActive: index === 0,
      }));
    }
    llmConfig = llmProviders.find((provider) => provider.isActive) ?? normalizeLlmProvider({});
    return [...llmProviders];
  },

  async addSource(input: NewSourceInput): Promise<RssSource> {
    if (isSupabaseConfigured) {
      return normalizeSource(await callRpc<RssSource>('upsert_feed_source', {
        p_title: input.name,
        p_feed_url: input.url,
        p_category_hint: input.categoryHint.trim() || null,
        p_enabled: true,
      }));
    }

    await delay(120);
    const source: RssSource = {
      id: `source-${crypto.randomUUID()}`,
      name: input.name,
      url: input.url,
      categoryHint: input.categoryHint,
      enabled: true,
      lastSyncedAt: new Date().toISOString(),
      storyCount: 0,
      averageRelevance: 0,
    };

    sources = [source, ...sources];
    return source;
  },

  async toggleSource(sourceId: string): Promise<RssSource[]> {
    if (isSupabaseConfigured) {
      const source = await callRpc<RssSource[]>('list_feed_sources').then((currentSources) =>
        currentSources.find((currentSource) => currentSource.id === sourceId),
      );

      if (!source) {
        return (await callRpc<RssSource[]>('list_feed_sources')).map((currentSource) => normalizeSource(currentSource));
      }

      const nextSources = await callRpc<RssSource[]>('set_feed_source_enabled', {
        p_source_id: sourceId,
        p_enabled: !source.enabled,
      });
      return nextSources.map((nextSource) => normalizeSource(nextSource));
    }

    await delay(100);
    sources = sources.map((source) =>
      source.id === sourceId ? { ...source, enabled: !source.enabled } : source,
    );
    return [...sources];
  },

  async updateSourceCategory(sourceId: string, categoryHint: string): Promise<RssSource[]> {
    if (isSupabaseConfigured) {
      try {
        const nextSources = await callRpc<RssSource[]>('update_feed_source_category', {
          p_source_id: sourceId,
          p_category_hint: categoryHint.trim() || null,
        });
        return nextSources.map((source) => normalizeSource(source));
      } catch {
        const currentSources = await callRpc<RssSource[]>('list_feed_sources');
        const source = currentSources.find((currentSource) => currentSource.id === sourceId);

        if (!source) {
          return currentSources.map((source) => normalizeSource(source));
        }

        await callRpc<RssSource>('upsert_feed_source', {
          p_title: source.name,
          p_feed_url: source.url,
          p_category_hint: categoryHint.trim() || null,
          p_enabled: source.enabled,
        });

        return (await callRpc<RssSource[]>('list_feed_sources')).map((source) => normalizeSource(source));
      }
    }

    await delay(90);
    sources = sources.map((source) =>
      source.id === sourceId ? { ...source, categoryHint: categoryHint.trim() } : source,
    );
    return sources.map((source) => normalizeSource(source));
  },

  async updateSource(sourceId: string, input: NewSourceInput): Promise<RssSource[]> {
    if (isSupabaseConfigured) {
      try {
        const nextSources = await callRpc<RssSource[]>('update_feed_source', {
          p_source_id: sourceId,
          p_title: input.name,
          p_feed_url: input.url,
          p_category_hint: input.categoryHint.trim() || null,
        });
        return nextSources.map((source) => normalizeSource(source));
      } catch {
        if (!supabase) {
          throw new Error('Unable to update source.');
        }

        const { error } = await supabase
          .from('feed_sources')
          .update({
            title: input.name,
            feed_url: input.url,
            category_hint: input.categoryHint.trim() || null,
            updated_at: new Date().toISOString(),
          })
          .eq('id', sourceId);

        if (error) {
          throw error;
        }

        return (await callRpc<RssSource[]>('list_feed_sources')).map((source) => normalizeSource(source));
      }
    }

    await delay(100);
    sources = sources.map((source) =>
      source.id === sourceId
        ? {
            ...source,
            name: input.name,
            url: input.url,
            categoryHint: input.categoryHint.trim(),
            lastSyncedAt: new Date().toISOString(),
          }
        : source,
    );
    return sources.map((source) => normalizeSource(source));
  },

  async deleteSource(sourceId: string): Promise<RssSource[]> {
    if (isSupabaseConfigured) {
      try {
        const nextSources = await callRpc<RssSource[]>('delete_feed_source', {
          p_source_id: sourceId,
        });
        return nextSources.map((source) => normalizeSource(source));
      } catch {
        if (!supabase) {
          throw new Error('Unable to delete source.');
        }

        const { error } = await supabase.from('feed_sources').delete().eq('id', sourceId);

        if (error) {
          throw error;
        }

        return (await callRpc<RssSource[]>('list_feed_sources')).map((source) => normalizeSource(source));
      }
    }

    await delay(100);
    sources = sources.filter((source) => source.id !== sourceId);
    return sources.map((source) => normalizeSource(source));
  },

  async markArticleRead(articleId: string, isRead: boolean): Promise<Article[]> {
    if (isSupabaseConfigured) {
      try {
        const nextArticles = await callRpc<Article[]>('mark_article_read', {
          p_article_id: articleId,
          p_is_read: isRead,
        });
        return nextArticles.map((article) => normalizeArticle(article));
      } catch {
        if (!supabase) {
          throw new Error('Unable to update read state.');
        }

        const { error } = await supabase
          .from('articles')
          .update({ is_read: isRead })
          .eq('id', articleId);

        if (error) {
          throw error;
        }

        return this.getArticles();
      }
    }

    await delay(90);
    articles = articles.map((article) =>
      article.id === articleId ? { ...article, isRead } : article,
    );
    return articles.map((article) => normalizeArticle(article));
  },

  async syncFeeds(
    userId?: string,
    signal?: AbortSignal,
    onProgress?: (event: SyncProgressEvent) => void,
    sourceId?: string,
  ): Promise<FeedSyncResult> {
    if (isSupabaseConfigured) {
      if (!userId) {
        throw new Error('Sign in before syncing feeds.');
      }

      const result = await runSyncJob<Parameters<typeof toFeedSyncResult>[0]>(
        '/feeds/sync/jobs',
        userId,
        signal,
        onProgress,
        sourceId,
      );
      return toFeedSyncResult(result);
    }

    const sourcesToSync = sourceId
      ? sources.filter((source) => source.id === sourceId)
      : sources.filter((source) => source.enabled);

    onProgress?.({
      jobId: 'demo-sync',
      mode: 'articles',
      status: 'running',
      phase: 'syncing_source',
      message: sourceId ? 'Syncing selected demo feed.' : 'Syncing demo feeds.',
      current: 0,
      total: 1,
      source: sourcesToSync[0]?.name,
    });
    await abortableDelay(520, signal);
    const now = new Date().toISOString();
    sources = sources.map((source) =>
      sourcesToSync.some((syncedSource) => syncedSource.id === source.id)
        ? { ...source, lastSyncedAt: now }
        : source,
    );

    return {
      userId: userId ?? 'demo-user',
      sourceCount: sourcesToSync.length,
      discovered: 0,
      skippedDuplicates: 0,
      crawled: 0,
      parsed: 0,
      persisted: 0,
      failures: [],
    };
  },

  async syncHeadlines(
    userId?: string,
    signal?: AbortSignal,
    onProgress?: (event: SyncProgressEvent) => void,
    category?: string,
    focus: BriefingFocus = 'balanced',
    briefingOnly?: boolean,
  ): Promise<HeadlineSyncResult> {
    if (isSupabaseConfigured) {
      if (!userId) {
        throw new Error('Sign in before syncing headlines.');
      }

      const result = await runSyncJob<Parameters<typeof toHeadlineSyncResult>[0]>(
        '/headlines/sync/jobs',
        userId,
        signal,
        onProgress,
        undefined,
        category,
        focus,
        briefingOnly ?? Boolean(category?.trim()),
      );
      return toHeadlineSyncResult(result);
    }

    const feedSync = briefingOnly || Boolean(category?.trim())
      ? {
          userId: userId ?? 'demo-user',
          sourceCount: 0,
          discovered: 0,
          skippedDuplicates: 0,
          crawled: 0,
          parsed: 0,
          persisted: 0,
          failures: [],
        }
      : await this.syncFeeds(userId, signal, onProgress);
    return {
      userId: userId ?? 'demo-user',
      feedSync,
      briefing: null,
      failures: [],
    };
  },

  async getActiveSyncJob({ userId }: { userId: string }): Promise<SyncProgressEvent | null> {
    if (!isSupabaseConfigured) {
      return null;
    }

    const response = await fetch(`${backendApiUrl}/sync/jobs/active?user_id=${encodeURIComponent(userId)}`);

    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      const errorBody = await response.json().catch(() => null);
      throw new Error(formatApiError(errorBody?.detail, 'Unable to get active sync job.'));
    }

    return (await response.json()) as SyncProgressEvent;
  },

  async resumeSyncJob(
    jobId: string,
    signal?: AbortSignal,
    onProgress?: (event: SyncProgressEvent) => void,
  ): Promise<unknown> {
    if (!isSupabaseConfigured) {
      throw new Error('Backend is not configured.');
    }

    return pollSyncJob<unknown>(jobId, signal, onProgress);
  },
};
