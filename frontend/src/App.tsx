import { useEffect, useMemo, useState } from 'react';
import { RefreshCw, X, XCircle } from 'lucide-react';
import { HeadlinesBriefing } from './components/articles/HeadlinesBriefing';
import { ArticleList } from './components/articles/ArticleList';
import { LoginScreen } from './components/auth/LoginScreen';
import { InsightSummary } from './components/articles/InsightSummary';
import { NewsFilters } from './components/filters/NewsFilters';
import { AppShell } from './components/layout/AppShell';
import { CustomizationPage } from './components/customization/CustomizationPage';
import { LlmManagement } from './components/llm/LlmManagement';
import { InterestOnboarding } from './components/onboarding/InterestOnboarding';
import { PageHeader } from './components/layout/PageHeader';
import { AddSourceForm } from './components/sources/AddSourceForm';
import { SourceList } from './components/sources/SourceList';
import { useArticleFilters } from './hooks/useArticleFilters';
import { useAuth } from './hooks/useAuth';
import { useNewsData } from './hooks/useNewsData';
import { useUserInterests } from './hooks/useUserInterests';
import { defaultNewsThemes } from './data/defaultInterests';
import { byImpact, byNewest, isArticleFromToday } from './utils/articleDates';

type View = 'today' | 'backlog' | 'headlines' | 'sources' | 'customization' | 'llm';

export const App = () => {
  const [activeView, setActiveView] = useState<View>('headlines');
  const [isSyncSummaryDismissed, setIsSyncSummaryDismissed] = useState(false);
  const [hasUnsavedCustomization, setHasUnsavedCustomization] = useState(false);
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
  const syncSummary = syncError
    ? syncError
    : lastSyncResult
      ? `${lastSyncMode === 'headlines' ? 'Built briefing after syncing' : 'Synced'} ${lastSyncResult.sourceCount} feeds. Parsed ${lastSyncResult.parsed} new articles${lastSyncResult.failures.length > 0 ? `, ${lastSyncResult.failures.length} failed` : ''}.`
      : null;

  useEffect(() => {
    setIsSyncSummaryDismissed(false);
  }, [lastSyncResult, syncError]);

  const confirmDiscardCustomization = () =>
    !hasUnsavedCustomization || window.confirm('Discard unsaved customization changes?');

  const handleViewChange = (view: View) => {
    if (view === activeView) {
      return;
    }

    if (!confirmDiscardCustomization()) {
      return;
    }

    setActiveView(view);
  };

  const handleSignOut = () => {
    if (!confirmDiscardCustomization()) {
      return;
    }

    signOut();
  };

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
        onClick={isSyncing ? cancelFeedSync : syncFeeds}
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
            {isLoading ? (
              <div className="loading-panel">Loading stories</div>
            ) : (
              <ArticleList articles={filteredTodaysArticles} onReadChange={setArticleRead} />
            )}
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
            {isLoading ? (
              <div className="loading-panel">Loading backlog</div>
            ) : (
              <ArticleList articles={filteredBacklogArticles} onReadChange={setArticleRead} />
            )}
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
            />
          </div>
        </>
      );
    }

    if (activeView === 'customization' && interestProfile) {
      return (
        <>
          <PageHeader
            eyebrow="Customization"
            title="Tune themes, categories, and user context"
            description="Edit the themes used for scoring, manage source categories, and update the summary the parser uses for relevance."
          />
          <CustomizationPage
            profile={interestProfile}
            error={interestsError}
            onSave={saveInterests}
            onDirtyChange={setHasUnsavedCustomization}
          />
        </>
      );
    }

    return (
      <>
        <PageHeader
          eyebrow="LLM management"
          title="Connect the parser to your model service"
          description="Store the endpoint and API credential that the backend parser will use for RSS summarization, scoring, and categorization."
        />
        <LlmManagement
          config={llmConfig}
          providers={llmProviders}
          onSave={saveLlmConfig}
          onSetActive={setActiveLlmProvider}
          onUpdate={updateLlmProvider}
          onDelete={deleteLlmProvider}
        />
      </>
    );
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
