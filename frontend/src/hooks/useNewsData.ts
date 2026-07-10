import { useEffect, useMemo, useRef, useState } from 'react';
import { newsApi } from '../services/newsApi';
import type {
  Article,
  BriefingFocus,
  DailyBriefing,
  FeedSyncResult,
  HeadlineSyncResult,
  LlmProviderConfig,
  LlmProviderInput,
  LlmProviderUpdateInput,
  NewSourceInput,
  RssSource,
  SyncProgressEvent,
} from '../types/news';

export const useNewsData = (userId: string | null, enabled = true) => {
  const [articles, setArticles] = useState<Article[]>([]);
  const [sources, setSources] = useState<RssSource[]>([]);
  const [dailyBriefing, setDailyBriefing] = useState<DailyBriefing | null>(null);
  const [dailyBriefingFocus, setDailyBriefingFocus] = useState<BriefingFocus>('impact');
  const [llmProviders, setLlmProviders] = useState<LlmProviderConfig[]>([]);
  const [llmConfig, setLlmConfig] = useState<LlmProviderConfig>({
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
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isSyncingHeadlines, setIsSyncingHeadlines] = useState(false);
  const [syncingSourceId, setSyncingSourceId] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncProgress, setSyncProgress] = useState<SyncProgressEvent | null>(null);
  const [lastSyncResult, setLastSyncResult] = useState<FeedSyncResult | null>(null);
  const [lastSyncMode, setLastSyncMode] = useState<'articles' | 'headlines' | null>(null);
  const feedSyncAbortController = useRef<AbortController | null>(null);
  const headlineSyncAbortController = useRef<AbortController | null>(null);
  const isSyncingRef = useRef(false);
  const isSyncingHeadlinesRef = useRef(false);
  const resumeInitiatedRef = useRef(false);

  const isAbortError = (caughtError: unknown) =>
    caughtError instanceof DOMException && caughtError.name === 'AbortError';

  const refreshNewsData = async () => {
    const [nextArticles, nextSources, nextLlmConfig, nextLlmProviders, nextDailyBriefing] = await Promise.all([
      newsApi.getArticles(),
      newsApi.getSources(),
      newsApi.getLlmConfig(),
      newsApi.getLlmProviders(),
      newsApi.getDailyBriefing(undefined, dailyBriefingFocus),
    ]);

    setArticles(nextArticles);
    setSources(nextSources);
    setLlmConfig(nextLlmConfig);
    setLlmProviders(nextLlmProviders);
    setDailyBriefing(nextDailyBriefing);
  };

  const reloadDailyBriefing = async (focus: BriefingFocus) => {
    const nextBriefing = await newsApi.getDailyBriefing(undefined, focus);
    setDailyBriefing(nextBriefing);
    setDailyBriefingFocus(focus);
  };

  useEffect(() => {
    let isMounted = true;

    if (!enabled) {
      setArticles([]);
      setSources([]);
      setDailyBriefing(null);
      setLlmProviders([]);
      setLlmConfig({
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
      });
      setIsLoading(false);
      return () => {
        isMounted = false;
      };
    }

    setIsLoading(true);

    Promise.all([
      newsApi.getArticles(),
      newsApi.getSources(),
      newsApi.getLlmConfig(),
      newsApi.getLlmProviders(),
      newsApi.getDailyBriefing(undefined, 'impact'),
    ]).then(([nextArticles, nextSources, nextLlmConfig, nextLlmProviders, nextDailyBriefing]) => {
      if (!isMounted) {
        return;
      }

      setArticles(nextArticles);
      setSources(nextSources);
      setLlmConfig(nextLlmConfig);
      setLlmProviders(nextLlmProviders);
      setDailyBriefing(nextDailyBriefing);
      setDailyBriefingFocus('impact');
      setIsLoading(false);
    });

    return () => {
      isMounted = false;
    };
  }, [enabled, userId]);

  // Keep refs in sync with state so we can read them in the resume effect
  // without adding state variables as dependencies.
  useEffect(() => {
    isSyncingRef.current = isSyncing;
  }, [isSyncing]);

  useEffect(() => {
    isSyncingHeadlinesRef.current = isSyncingHeadlines;
  }, [isSyncingHeadlines]);

  // On mount, check for an active sync job and resume polling it so the
  // progress bar survives page refreshes and tab closes/reopens.
  useEffect(() => {
    if (!enabled || !userId) return;
    if (isSyncingRef.current || isSyncingHeadlinesRef.current) return;
    if (resumeInitiatedRef.current) return;

    let cancelled = false;
    let abortController: AbortController | null = null;
    let mode: 'articles' | 'headlines' | null = null;

    const resume = async () => {
      try {
        const event = await newsApi.getActiveSyncJob({ userId });
        if (!event || cancelled) return;

        resumeInitiatedRef.current = true;
        mode = event.mode;
        abortController = new AbortController();

        setSyncProgress(event);

        if (mode === 'articles') {
          setIsSyncing(true);
          feedSyncAbortController.current = abortController;
        } else {
          setIsSyncingHeadlines(true);
          headlineSyncAbortController.current = abortController;
        }

        if (cancelled) return;

        const result = await newsApi.resumeSyncJob(
          event.jobId,
          abortController.signal,
          setSyncProgress,
        );

        if (cancelled) return;

        if (mode === 'articles') {
          setLastSyncResult(result as FeedSyncResult);
          setLastSyncMode('articles');
        } else {
          const headlineResult = result as HeadlineSyncResult;
          setLastSyncResult({ ...headlineResult.feedSync, failures: headlineResult.failures });
          setLastSyncMode('headlines');
        }

        await refreshNewsData();
      } catch (caughtError) {
        if (cancelled) return;
        if (isAbortError(caughtError)) return;

        const message = caughtError instanceof Error ? caughtError.message : 'Unable to resume sync.';
        setSyncError(message);
      } finally {
        if (cancelled) return;

        if (mode === 'articles') {
          if (feedSyncAbortController.current === abortController) {
            feedSyncAbortController.current = null;
          }
          setIsSyncing(false);
          setSyncingSourceId(null);
        } else if (mode === 'headlines') {
          if (headlineSyncAbortController.current === abortController) {
            headlineSyncAbortController.current = null;
          }
          setIsSyncingHeadlines(false);
        }
      }
    };

    resume();

    return () => {
      cancelled = true;
      abortController?.abort();
    };
  }, [enabled, userId]);

  const unreadCount = useMemo(
    () => articles.filter((article) => !article.isRead).length,
    [articles],
  );

  const addSource = async (input: NewSourceInput) => {
    const source = await newsApi.addSource(input);
    setSources((currentSources) => [source, ...currentSources]);
  };

  const toggleSource = async (sourceId: string) => {
    setSources(await newsApi.toggleSource(sourceId));
  };

  const updateSourceCategory = async (sourceId: string, categoryHint: string) => {
    setSources((currentSources) =>
      currentSources.map((source) =>
        source.id === sourceId ? { ...source, categoryHint } : source,
      ),
    );

    try {
      setSources(await newsApi.updateSourceCategory(sourceId, categoryHint));
    } catch {
      setSources(await newsApi.getSources());
    }
  };

  const updateSource = async (sourceId: string, input: NewSourceInput) => {
    setSources(await newsApi.updateSource(sourceId, input));
  };

  const deleteSource = async (sourceId: string) => {
    setSources(await newsApi.deleteSource(sourceId));
  };

  const setArticleRead = async (articleId: string, isRead: boolean) => {
    const previousArticles = articles;
    setArticles((currentArticles) =>
      currentArticles.map((article) =>
        article.id === articleId ? { ...article, isRead } : article,
      ),
    );

    try {
      const nextArticles = await newsApi.markArticleRead(articleId, isRead);
      setArticles(
        nextArticles.map((article) =>
          article.id === articleId ? { ...article, isRead } : article,
        ),
      );
    } catch {
      setArticles(previousArticles);
    }
  };

  const saveLlmConfig = async (input: LlmProviderInput) => {
    const nextConfig = await newsApi.saveLlmConfig(input, userId ?? undefined);
    setLlmConfig(nextConfig);
    setLlmProviders((currentProviders) => {
      const remainingProviders = currentProviders.filter(
        (provider) => provider.id !== nextConfig.id,
      );
      return [
        nextConfig,
        ...remainingProviders.map((provider) => ({ ...provider, isActive: false })),
      ];
    });

    const refreshedProviders = await newsApi.getLlmProviders();
    setLlmProviders(refreshedProviders.length > 0 ? refreshedProviders : [nextConfig]);
  };

  const setActiveLlmProvider = async (providerId: string) => {
    const nextProviders = await newsApi.setActiveLlmProvider(providerId);
    const providersById = new Map(nextProviders.map((provider) => [provider.id, provider]));
    const currentIds = new Set(llmProviders.map((provider) => provider.id));
    const orderedProviders = [
      ...llmProviders.map((provider) => providersById.get(provider.id) ?? provider),
      ...nextProviders.filter((provider) => !currentIds.has(provider.id)),
    ];
    setLlmProviders(orderedProviders);
    setLlmConfig(
      orderedProviders.find((provider) => provider.isActive) ??
        nextProviders.find((provider) => provider.isActive) ??
        (await newsApi.getLlmConfig()),
    );
  };

  const updateLlmProvider = async (providerId: string, input: LlmProviderUpdateInput) => {
    const nextProviders = await newsApi.updateLlmProvider(providerId, input, userId ?? undefined);
    setLlmProviders(nextProviders);
    setLlmConfig(
      nextProviders.find((provider) => provider.isActive) ??
        nextProviders[0] ??
        (await newsApi.getLlmConfig()),
    );
  };

  const deleteLlmProvider = async (providerId: string) => {
    const nextProviders = await newsApi.deleteLlmProvider(providerId, userId ?? undefined);
    setLlmProviders(nextProviders);
    setLlmConfig(
      nextProviders.find((provider) => provider.isActive) ??
        nextProviders[0] ??
        (await newsApi.getLlmConfig()),
    );
  };

  const syncFeeds = async (sourceId?: string) => {
    if (isSyncing) {
      return;
    }

    const abortController = new AbortController();
    feedSyncAbortController.current = abortController;
    setIsSyncing(true);
    setSyncingSourceId(sourceId ?? null);
    setSyncError(null);
    setLastSyncResult(null);
    setSyncProgress({
      jobId: sourceId ? 'starting-source-sync' : 'starting-feed-sync',
      mode: 'articles',
      status: 'running',
      phase: 'starting',
      message: sourceId ? 'Starting source sync.' : 'Starting feed sync.',
      current: 0,
      total: 1,
    });

    try {
      const result = await newsApi.syncFeeds(
        userId ?? undefined,
        abortController.signal,
        setSyncProgress,
        sourceId,
      );
      setLastSyncResult(result);
      setLastSyncMode('articles');
      await refreshNewsData();
    } catch (caughtError) {
      if (isAbortError(caughtError)) {
        return;
      }

      const message = caughtError instanceof Error ? caughtError.message : 'Unable to sync feeds.';
      setSyncError(message);
    } finally {
      if (feedSyncAbortController.current === abortController) {
        feedSyncAbortController.current = null;
      }
      setIsSyncing(false);
      setSyncingSourceId(null);
    }
  };

  const cancelFeedSync = () => {
    feedSyncAbortController.current?.abort();
    feedSyncAbortController.current = null;
    setSyncError(null);
    setLastSyncResult(null);
    setSyncProgress((currentProgress) => currentProgress ? {
      ...currentProgress,
      status: 'canceling',
      phase: 'canceling',
      message: 'Canceling sync.',
    } : null);
    setIsSyncing(false);
    setSyncingSourceId(null);
  };

  const syncHeadlines = async (category?: string, focus: BriefingFocus = 'balanced', briefingOnly?: boolean) => {
    if (isSyncingHeadlines) {
      return;
    }

    const abortController = new AbortController();
    headlineSyncAbortController.current = abortController;
    setIsSyncingHeadlines(true);
    setSyncError(null);
    setLastSyncResult(null);
    setSyncProgress({
      jobId: 'starting-headline-sync',
      mode: 'headlines',
      status: 'running',
      phase: 'starting',
      message: 'Starting briefing sync.',
      current: 0,
      total: 1,
    });

    try {
      const result = await newsApi.syncHeadlines(
        userId ?? undefined,
        abortController.signal,
        setSyncProgress,
        category,
        focus,
        briefingOnly,
      );
      setLastSyncResult({
        ...result.feedSync,
        failures: result.failures,
      });
      setLastSyncMode('headlines');
      await refreshNewsData();
      return result;
    } catch (caughtError) {
      if (isAbortError(caughtError)) {
        return;
      }

      const message = caughtError instanceof Error ? caughtError.message : 'Unable to sync headlines.';
      setSyncError(message);
    } finally {
      if (headlineSyncAbortController.current === abortController) {
        headlineSyncAbortController.current = null;
      }
      setIsSyncingHeadlines(false);
    }
  };

  const cancelHeadlineSync = () => {
    headlineSyncAbortController.current?.abort();
    headlineSyncAbortController.current = null;
    setSyncError(null);
    setLastSyncResult(null);
    setSyncProgress((currentProgress) => currentProgress ? {
      ...currentProgress,
      status: 'canceling',
      phase: 'canceling',
      message: 'Canceling briefing sync.',
    } : null);
    setIsSyncingHeadlines(false);
  };

  return {
    articles,
    sources,
    dailyBriefing,
    dailyBriefingFocus,
    llmConfig,
    llmProviders,
    isLoading,
    isSyncing,
    isSyncingHeadlines,
    syncingSourceId,
    syncError,
    syncProgress,
    lastSyncResult,
    lastSyncMode,
    unreadCount,
    addSource,
    toggleSource,
    updateSourceCategory,
    updateSource,
    deleteSource,
    setArticleRead,
    saveLlmConfig,
    setActiveLlmProvider,
    updateLlmProvider,
    deleteLlmProvider,
    syncFeeds,
    cancelFeedSync,
    syncHeadlines,
    cancelHeadlineSync,
    reloadDailyBriefing,
  };
};
