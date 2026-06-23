import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, RefreshCw, X, XCircle } from 'lucide-react';
import { HeadlinesBriefing } from './components/articles/HeadlinesBriefing';
import { ArticleList } from './components/articles/ArticleList';
import { LoginScreen } from './components/auth/LoginScreen';
import { InsightSummary } from './components/articles/InsightSummary';
import { ArticleSortControl } from './components/filters/ArticleSortControl';
import { NewsFilters } from './components/filters/NewsFilters';
import { AppShell } from './components/layout/AppShell';
import { InterestOnboarding } from './components/onboarding/InterestOnboarding';
import { PageHeader } from './components/layout/PageHeader';
import { ProfilePage } from './components/profile/ProfilePage';
import { AddSourceForm } from './components/sources/AddSourceForm';
import { SourceList } from './components/sources/SourceList';
import { useArticleFilters } from './hooks/useArticleFilters';
import { useAuth } from './hooks/useAuth';
import { useNewsData } from './hooks/useNewsData';
import { useUserInterests } from './hooks/useUserInterests';
import { defaultNewsThemes } from './data/defaultInterests';
import { newsApi } from './services/newsApi';
import { isSupabaseConfigured } from './services/supabaseClient';
import type { AutoSyncMode, ProfileSyncSettings } from './types/news';
import { byImpact, byNewest, isArticleFromToday } from './utils/articleDates';

type View = 'today' | 'backlog' | 'headlines' | 'sources' | 'profile';

const defaultSyncSettings: ProfileSyncSettings = {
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

const isSameLocalDate = (firstDate: Date, secondDate: Date) =>
  firstDate.getFullYear() === secondDate.getFullYear() &&
  firstDate.getMonth() === secondDate.getMonth() &&
  firstDate.getDate() === secondDate.getDate();

const isAfterPreferredTime = (settings: ProfileSyncSettings, now: Date) => {
  const [hours, minutes] = settings.syncTime.split(':').map(Number);
  const preferredTime = new Date(now);
  preferredTime.setHours(Number.isFinite(hours) ? hours : 8, Number.isFinite(minutes) ? minutes : 0, 0, 0);

  return now >= preferredTime;
};

const shouldRunAutomaticSync = (settings: ProfileSyncSettings, now = new Date()) => {
  if (!settings.automaticSyncEnabled || !isAfterPreferredTime(settings, now)) {
    return false;
  }

  const lastRunAt = settings.lastAutomaticSyncAt ? new Date(settings.lastAutomaticSyncAt) : null;

  if (!lastRunAt || Number.isNaN(lastRunAt.getTime())) {
    return true;
  }

  if (settings.syncFrequency === 'hourly') {
    return now.getTime() - lastRunAt.getTime() >= 60 * 60 * 1000;
  }

  if (settings.syncFrequency === 'every_6_hours') {
    return now.getTime() - lastRunAt.getTime() >= 6 * 60 * 60 * 1000;
  }

  if (settings.syncFrequency === 'weekdays') {
    const day = now.getDay();
    return day !== 0 && day !== 6 && !isSameLocalDate(now, lastRunAt);
  }

  if (settings.syncFrequency === 'weekly') {
    return now.getDay() === 1 && now.getTime() - lastRunAt.getTime() >= 6 * 24 * 60 * 60 * 1000;
  }

  return !isSameLocalDate(now, lastRunAt);
};

export const App = () => {
  const [activeView, setActiveView] = useState<View>('headlines');
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null);
  const [isSyncSummaryDismissed, setIsSyncSummaryDismissed] = useState(false);
  const [hasUnsavedCustomization, setHasUnsavedCustomization] = useState(false);
  const [syncSettings, setSyncSettings] = useState<ProfileSyncSettings>(defaultSyncSettings);
  const isAutomaticSyncRunning = useRef(false);
  const syncSettingsRequestId = useRef(0);
  const { user, status, error, notice, signIn, signUp, signOut } = useAuth();
  const isAuthenticated = status === 'authenticated' && user !== null;
  const {
    isLoading: interestsLoading,
    error: interestsError,
    hasCompletedInterests,
    profile: interestProfile,
    saveInterests,
  } = useUserInterests(user?.id ?? null, isAuthenticated);
  const {
    articles,
    sources,
    dailyBriefing,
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
  } = useNewsData(user?.id ?? null, isAuthenticated && hasCompletedInterests);
  const articlesWithSourceCategories = useMemo(() => {
    const sourceCategoryById = new Map(sources.map((source) => [source.id, source.categoryHint]));
    const sourceCategoryByName = new Map(sources.map((source) => [source.name, source.categoryHint]));

    return articles.map((article) => ({
      ...article,
      sourceCategory:
        article.sourceCategory ||
        sourceCategoryById.get(article.sourceId) ||
        sourceCategoryByName.get(article.sourceName) ||
        '',
    }));
  }, [articles, sources]);
  const todaysArticles = useMemo(
    () => articlesWithSourceCategories.filter((article) => isArticleFromToday(article)).sort(byNewest),
    [articlesWithSourceCategories],
  );
  const backlogArticles = useMemo(
    () => articlesWithSourceCategories.filter((article) => !isArticleFromToday(article)).sort(byNewest),
    [articlesWithSourceCategories],
  );
  const headlineArticles = useMemo(
    () => [...todaysArticles].sort(byImpact).slice(0, 6),
    [todaysArticles],
  );
  const todaysUnreadCount = useMemo(
    () => todaysArticles.filter((article) => !article.isRead).length,
    [todaysArticles],
  );
  const needsSources = sources.length === 0;
  const needsLlm = llmProviders.length === 0 && llmConfig.status !== 'configured';
  const selectedSource = useMemo(
    () => sources.find((source) => source.id === selectedSourceId) ?? null,
    [selectedSourceId, sources],
  );
  const selectedSourceArticles = useMemo(() => {
    if (!selectedSource) {
      return [];
    }

    return articlesWithSourceCategories
      .filter(
        (article) =>
          article.sourceId === selectedSource.id ||
          article.sourceName === selectedSource.name ||
          article.sourceUrl === selectedSource.url,
      )
      .sort(byNewest);
  }, [articlesWithSourceCategories, selectedSource]);
  const sourceCategoryOptions = useMemo(
    () => [...(interestProfile?.sourceCategories ?? [])].sort((first, second) => first.localeCompare(second)),
    [interestProfile],
  );
  const themeOptions = useMemo(
    () => [
      ...new Set([
        ...defaultNewsThemes,
        ...(interestProfile?.interests ?? []).filter(
          (theme) => !defaultNewsThemes.some((defaultTheme) => defaultTheme.toLowerCase() === theme.toLowerCase()),
        ),
      ]),
    ].sort((first, second) => first.localeCompare(second)),
    [interestProfile],
  );
  const {
    filters: todayFilters,
    filteredArticles: filteredTodaysArticles,
    setFilters: setTodayFilters,
    resetFilters: resetTodayFilters,
  } = useArticleFilters(todaysArticles);
  const {
    filters: backlogFilters,
    filteredArticles: filteredBacklogArticles,
    setFilters: setBacklogFilters,
    resetFilters: resetBacklogFilters,
  } = useArticleFilters(backlogArticles);
  const {
    filters: sourceFilters,
    filteredArticles: filteredSourceArticles,
    setFilters: setSourceFilters,
    resetFilters: resetSourceFilters,
  } = useArticleFilters(selectedSourceArticles);
  const handleSelectSource = (sourceId: string) => {
    setSelectedSourceId(sourceId);
    resetSourceFilters();
  };
  const syncSummary = syncError
    ? syncError
    : lastSyncResult
      ? `${lastSyncMode === 'headlines' ? 'Built briefing after syncing' : 'Synced'} ${lastSyncResult.sourceCount} feeds. Parsed ${lastSyncResult.parsed} new articles${lastSyncResult.failures.length > 0 ? `, ${lastSyncResult.failures.length} failed` : ''}.`
      : null;

  useEffect(() => {
    setIsSyncSummaryDismissed(false);
  }, [lastSyncResult, syncError]);

  useEffect(() => {
    if (!user) {
      setSyncSettings(defaultSyncSettings);
      return;
    }

    const requestId = syncSettingsRequestId.current + 1;
    syncSettingsRequestId.current = requestId;

    newsApi.getSyncPreferences(user.id).then((nextSettings) => {
      if (syncSettingsRequestId.current === requestId) {
        setSyncSettings(nextSettings);
      }
    }).catch(() => {
      if (syncSettingsRequestId.current === requestId) {
        setSyncSettings(defaultSyncSettings);
      }
    });
  }, [user]);

  useEffect(() => {
    if (selectedSourceId && !selectedSource) {
      setSelectedSourceId(null);
    }
  }, [selectedSource, selectedSourceId]);

  const confirmDiscardCustomization = () =>
    !hasUnsavedCustomization || window.confirm('Discard unsaved customization changes?');

  const handleViewChange = (view: View) => {
    if (view === activeView) {
      return;
    }

    if (!confirmDiscardCustomization()) {
      return;
    }

    if (view !== 'sources') {
      setSelectedSourceId(null);
    }

    setActiveView(view);
  };

  const handleSignOut = () => {
    if (!confirmDiscardCustomization()) {
      return;
    }

    signOut();
  };

  const handleRunSync = (mode: AutoSyncMode) => {
    if (mode === 'headlines') {
      void syncHeadlines();
      return;
    }

    void syncFeeds();
  };

  const handleSyncSettingsChange = (nextSettings: ProfileSyncSettings) => {
    setSyncSettings(nextSettings);

    if (!user) {
      return;
    }

    void newsApi.saveSyncPreferences(user.id, nextSettings).then(setSyncSettings).catch(() => undefined);
  };

  useEffect(() => {
    if (
      isSupabaseConfigured ||
      !isAuthenticated ||
      isSyncing ||
      isSyncingHeadlines ||
      !syncSettings.automaticSyncEnabled
    ) {
      return undefined;
    }

    const runAutomaticSync = () => {
      if (isAutomaticSyncRunning.current || !shouldRunAutomaticSync(syncSettings)) {
        return;
      }

      isAutomaticSyncRunning.current = true;
      const syncTask = syncSettings.syncMode === 'headlines' ? syncHeadlines() : syncFeeds();

      void syncTask.finally(() => {
        isAutomaticSyncRunning.current = false;
        const nextSettings = {
          ...syncSettings,
          lastAutomaticSyncAt: new Date().toISOString(),
        };
        setSyncSettings(nextSettings);
        void newsApi.saveSyncPreferences(user?.id, nextSettings).catch(() => undefined);
      });
    };

    runAutomaticSync();
    const intervalId = window.setInterval(runAutomaticSync, 60 * 1000);

    return () => window.clearInterval(intervalId);
  }, [isAuthenticated, isSyncing, isSyncingHeadlines, syncFeeds, syncHeadlines, syncSettings]);

  const syncStatus = syncSummary && !isSyncSummaryDismissed ? (
    <div className="sync-status" data-state={syncError ? 'error' : 'ok'}>
      <span>{syncSummary}</span>
      <button
        type="button"
        className="sync-status__dismiss"
        aria-label="Dismiss sync status"
        onClick={() => setIsSyncSummaryDismissed(true)}
      >
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  ) : null;
  const syncProgressPercent = syncProgress?.total
    ? Math.min(100, Math.round(((syncProgress.current ?? 0) / syncProgress.total) * 100))
    : syncProgress?.status === 'completed'
      ? 100
      : 12;
  const isSyncActive = isSyncing || isSyncingHeadlines;
  const syncProgressTitle = syncProgress?.source
    ? `Syncing ${syncProgress.source}`
    : syncProgress?.mode === 'headlines'
      ? 'Syncing briefing'
      : 'Syncing articles';
  const syncProgressPanel = syncProgress && (isSyncing || isSyncingHeadlines) ? (
    <div className="sync-progress" data-state={syncProgress.status}>
      <div className="sync-progress__header">
        <span>{syncProgressTitle}</span>
        <strong>{syncProgressPercent}%</strong>
      </div>
      <p>{syncProgress.message}</p>
      <div className="sync-progress__track" aria-hidden="true">
        <span style={{ width: `${syncProgressPercent}%` }} />
      </div>
      <div className="sync-progress__meta">
        <span>{syncProgress.phase.replace(/_/g, ' ')}</span>
        {syncProgress.total ? (
          <span>{syncProgress.current ?? 0} of {syncProgress.total}</span>
        ) : null}
      </div>
    </div>
  ) : null;
  const syncActivityPanel = isSyncActive ? syncProgressPanel : syncStatus;
  const articleSyncAction = (
    <div className="sync-action" data-state={isSyncing ? 'active' : 'idle'}>
      <span className="sync-action__label">Feed sync</span>
      <button
        type="button"
        className={`sync-action__button${isSyncing ? ' is-cancel' : ''}`}
        onClick={isSyncing ? cancelFeedSync : () => void syncFeeds()}
      >
        {isSyncing ? <XCircle size={17} aria-hidden="true" /> : <RefreshCw size={17} aria-hidden="true" />}
        {isSyncing ? 'Cancel' : 'Sync'}
      </button>
    </div>
  );
  const headlineSyncAction = (
    <div className="sync-action" data-state={isSyncingHeadlines ? 'active' : 'idle'}>
      <span className="sync-action__label">Briefing sync</span>
      <button
        type="button"
        className={`sync-action__button${isSyncingHeadlines ? ' is-cancel' : ''}`}
        onClick={isSyncingHeadlines ? cancelHeadlineSync : syncHeadlines}
      >
        {isSyncingHeadlines ? <XCircle size={17} aria-hidden="true" /> : <RefreshCw size={17} aria-hidden="true" />}
        {isSyncingHeadlines ? 'Cancel' : 'Sync'}
      </button>
    </div>
  );

  const renderView = () => {
    if (activeView === 'today') {
      return (
        <>
          <PageHeader
            eyebrow="Today's articles"
            title="Fresh stories ranked for your interests"
            description="The latest parsed RSS stories for today, filtered by source category, theme, read state, relevance to you, and overall impact."
            actions={articleSyncAction}
          />
          {syncActivityPanel}
          <InsightSummary articles={todaysArticles} sources={sources} variant="today" />
          <div className="dashboard-grid">
            <NewsFilters
              filters={todayFilters}
              resultCount={filteredTodaysArticles.length}
              sourceCategories={sourceCategoryOptions}
              themes={themeOptions}
              onChange={setTodayFilters}
              onReset={resetTodayFilters}
            />
            <div className="feed-column">
              <ArticleSortControl
                value={todayFilters.sortBy}
                resultCount={filteredTodaysArticles.length}
                onChange={(sortBy) => setTodayFilters({ ...todayFilters, sortBy })}
              />
              {isLoading ? (
                <div className="loading-panel">Loading stories</div>
              ) : (
                <ArticleList articles={filteredTodaysArticles} onReadChange={setArticleRead} />
              )}
            </div>
          </div>
        </>
      );
    }

    if (activeView === 'backlog') {
      return (
        <>
          <PageHeader
            eyebrow="Article backlog"
            title="Older stories worth keeping in view"
            description="Everything before today, searchable and sortable so useful context does not disappear from the feed."
          />
          <InsightSummary articles={backlogArticles} sources={sources} />
          <div className="dashboard-grid">
            <NewsFilters
              filters={backlogFilters}
              resultCount={filteredBacklogArticles.length}
              sourceCategories={sourceCategoryOptions}
              themes={themeOptions}
              onChange={setBacklogFilters}
              onReset={resetBacklogFilters}
            />
            <div className="feed-column">
              <ArticleSortControl
                value={backlogFilters.sortBy}
                resultCount={filteredBacklogArticles.length}
                onChange={(sortBy) => setBacklogFilters({ ...backlogFilters, sortBy })}
              />
              {isLoading ? (
                <div className="loading-panel">Loading backlog</div>
              ) : (
                <ArticleList articles={filteredBacklogArticles} onReadChange={setArticleRead} />
              )}
            </div>
          </div>
        </>
      );
    }

    if (activeView === 'headlines') {
      return (
        <>
          <PageHeader
            eyebrow="Today's headlines"
            title="AI briefing on today's biggest hitters"
            description="A summary-led view of the highest overall-impact stories, with source references listed below for inspection."
            actions={headlineSyncAction}
          />
          {syncActivityPanel}
          {isLoading ? (
            <div className="loading-panel">Preparing headlines</div>
          ) : (
            <HeadlinesBriefing articles={headlineArticles} briefing={dailyBriefing} />
          )}
        </>
      );
    }

    if (activeView === 'sources') {
      if (selectedSource) {
        const sourceBackAction = (
          <>
            <button type="button" className="ghost-button" onClick={() => setSelectedSourceId(null)}>
              <ArrowLeft size={16} aria-hidden="true" />
              All sources
            </button>
            <button
              type="button"
              className="sync-action__button"
              onClick={() => void syncFeeds(selectedSource.id)}
              disabled={isSyncing || isSyncingHeadlines}
            >
              <RefreshCw size={17} aria-hidden="true" className={syncingSourceId === selectedSource.id ? 'is-spinning' : undefined} />
              {syncingSourceId === selectedSource.id ? 'Parsing' : 'Parse feed'}
            </button>
          </>
        );

        return (
          <>
            <PageHeader
              eyebrow="Source feed"
              title={selectedSource.name}
              description={`Parsed stories from ${selectedSource.name}, searchable and sortable without mixing in other feeds.`}
              actions={sourceBackAction}
            />
            <InsightSummary articles={selectedSourceArticles} sources={[selectedSource]} />
            <div className="dashboard-grid">
              <NewsFilters
                filters={sourceFilters}
                resultCount={filteredSourceArticles.length}
                sourceCategories={sourceCategoryOptions}
                themes={themeOptions}
                onChange={setSourceFilters}
                onReset={resetSourceFilters}
              />
              <div className="feed-column">
                <ArticleSortControl
                  value={sourceFilters.sortBy}
                  resultCount={filteredSourceArticles.length}
                  onChange={(sortBy) => setSourceFilters({ ...sourceFilters, sortBy })}
                />
                {isLoading ? (
                  <div className="loading-panel">Loading source feed</div>
                ) : (
                  <ArticleList articles={filteredSourceArticles} onReadChange={setArticleRead} />
                )}
              </div>
            </div>
          </>
        );
      }

      return (
        <>
          <PageHeader
            eyebrow="RSS source management"
            title="Tune the feeds behind the pipeline"
            description="Add RSS feeds, assign source categories, and enable or pause sources before they reach the parser."
          />
          <div className="sources-layout">
            <AddSourceForm sourceCategories={sourceCategoryOptions} onAddSource={addSource} />
            <SourceList
              sources={sources}
              sourceCategories={sourceCategoryOptions}
              onToggleSource={toggleSource}
              onCategoryChange={updateSourceCategory}
              onUpdateSource={updateSource}
              onDeleteSource={deleteSource}
              onSelectSource={handleSelectSource}
              onSyncSource={(sourceId) => void syncFeeds(sourceId)}
              syncingSourceId={syncingSourceId}
              isSyncing={isSyncing || isSyncingHeadlines}
            />
          </div>
        </>
      );
    }

    if (activeView === 'profile' && interestProfile && user) {
      return (
        <>
          <PageHeader
            eyebrow="Profile"
            title="Preferences, models, and sync settings"
            description="Manage your scoring profile, LLM providers, account details, and automatic sync schedule from one place."
          />
          <ProfilePage
            user={user}
            profile={interestProfile}
            error={interestsError}
            llmConfig={llmConfig}
            llmProviders={llmProviders}
            needsLlm={needsLlm}
            syncSettings={syncSettings}
            isSyncActive={isSyncActive}
            onSavePreferences={saveInterests}
            onDirtyChange={setHasUnsavedCustomization}
            onBeforeTabChange={confirmDiscardCustomization}
            onSaveLlmConfig={saveLlmConfig}
            onSetActiveLlmProvider={setActiveLlmProvider}
            onUpdateLlmProvider={updateLlmProvider}
            onDeleteLlmProvider={deleteLlmProvider}
            onSyncSettingsChange={handleSyncSettingsChange}
            onRunSync={handleRunSync}
          />
        </>
      );
    }

    return null;
  };

  if (status === 'loading') {
    return <div className="auth-loading">Checking session</div>;
  }

  if (!isAuthenticated) {
    return <LoginScreen error={error} notice={notice} onSignIn={signIn} onSignUp={signUp} />;
  }

  if (interestsLoading) {
    return <div className="auth-loading">Loading preferences</div>;
  }

  if (!hasCompletedInterests) {
    return <InterestOnboarding error={interestsError} onSave={saveInterests} />;
  }

  return (
    <AppShell
      activeView={activeView}
      unreadCount={todaysUnreadCount}
      needsSources={needsSources}
      needsLlm={needsLlm}
      user={user}
      onViewChange={handleViewChange}
      onSignOut={handleSignOut}
    >
      {renderView()}
    </AppShell>
  );
};
