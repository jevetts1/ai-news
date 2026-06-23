export type SourceCategory = string;
export type Theme = string;

export interface StoryScore {
  impact: number;
  relevance: number;
  novelty: number;
  confidence: number;
}

export interface ScoreComponent {
  score: number;
  reasoning: string;
}

export interface ThemeAlignmentScore extends ScoreComponent {
  theme: string;
}

export interface ImpactScoreInputs {
  consequenceScale: ScoreComponent;
  downstreamEffects: ScoreComponent;
  novelty: ScoreComponent;
  urgency: ScoreComponent;
  credibility: ScoreComponent;
}

export interface RelevanceScoreInputs {
  themeAlignments: ThemeAlignmentScore[];
  userSummaryAlignment: ScoreComponent;
}

export interface ScoreInputs {
  impact: ImpactScoreInputs;
  relevance: RelevanceScoreInputs;
}

export interface ScoreReasoning {
  impact: string;
  relevance: string;
}

export interface Article {
  id: string;
  title: string;
  summary: string;
  sourceId: string;
  sourceName: string;
  sourceUrl: string;
  sourceCategory: SourceCategory;
  publishedAt: string;
  themes: Theme[];
  score: StoryScore;
  scoreInputs?: ScoreInputs;
  scoreReasoning?: ScoreReasoning;
  readingMinutes: number;
  url: string;
  isRead: boolean;
  tags: string[];
}

export interface RssSource {
  id: string;
  name: string;
  url: string;
  categoryHint: SourceCategory;
  enabled: boolean;
  lastSyncedAt: string;
  storyCount: number;
  averageRelevance: number;
}

export type SortOption = 'newest' | 'oldest' | 'impact' | 'relevance';

export type ReadFilter = 'all' | 'unread' | 'read';

export interface NewsFilters {
  query: string;
  sourceCategory: SourceCategory | 'All';
  theme: Theme | 'All';
  readFilter: ReadFilter;
  sortBy: SortOption;
  minimumImpact: number;
  minimumRelevance: number;
}

export interface NewSourceInput {
  name: string;
  url: string;
  categoryHint: SourceCategory;
}

export type LlmProviderStatus = 'not_configured' | 'configured';

export interface LlmProviderConfig {
  id: string;
  providerLabel: string;
  baseUrl: string;
  modelName: string;
  apiKeyPreview: string;
  isActive: boolean;
  status: LlmProviderStatus;
  updatedAt: string | null;
  stats?: LlmProviderStats;
}

export type LlmProviderId = string;

export interface LlmProviderInput {
  providerLabel: string;
  baseUrl: string;
  modelName: string;
  apiKey: string;
}

export interface LlmProviderUpdateInput {
  providerLabel: string;
  baseUrl: string;
  modelName: string;
  apiKey?: string;
}

export interface LlmProviderStats {
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  averageLatencyMs: number;
  lastUsedAt: string | null;
  articleParseRequests: number;
  briefingRequests: number;
}

export interface FeedSyncResult {
  userId: string;
  sourceCount: number;
  discovered: number;
  skippedDuplicates: number;
  crawled: number;
  parsed: number;
  persisted: number;
  failures: string[];
}

export interface HeadlineSyncResult {
  userId: string;
  feedSync: FeedSyncResult;
  briefing: unknown | null;
  failures: string[];
}

export type SyncProgressStatus = 'queued' | 'running' | 'canceling' | 'completed' | 'failed' | 'canceled';

export interface SyncProgressEvent {
  jobId: string;
  mode: 'articles' | 'headlines';
  status: SyncProgressStatus;
  phase: string;
  message: string;
  current?: number;
  total?: number;
  source?: string;
  result?: unknown;
}

export type AutoSyncFrequency = 'hourly' | 'every_6_hours' | 'daily' | 'weekdays' | 'weekly';
export type AutoSyncMode = 'articles' | 'headlines';

export interface ProfileSyncSettings {
  automaticSyncEnabled: boolean;
  syncTime: string;
  syncFrequency: AutoSyncFrequency;
  syncMode: AutoSyncMode;
  timezone: string;
  limitPerSource: number;
  lastAutomaticSyncAt: string | null;
  nextRunAt: string | null;
  updatedAt: string | null;
}

export interface DailyBriefingReference {
  url: string;
  title: string;
  summary: string;
  category: string;
  tags: string[];
  scores: {
    impact: number;
    relevance: number;
  };
  why_it_matters: string;
  what_to_watch: string;
  llm_model: string;
  prompt_version: string;
}

export interface DailyBriefing {
  date: string;
  headline: string;
  summary: string;
  whyItMatters: string;
  whatToWatch: string;
  articleReferences: DailyBriefingReference[];
  llmModel: string;
  promptVersion: string;
}
