import { ExternalLink, Gauge, Newspaper, RadioTower, Sparkles, TrendingUp } from 'lucide-react';
import type { Article, RssSource } from '../../types/news';
import { formatCompactNumber, formatRelativeTime, formatSyncTime } from '../../utils/formatters';
import { HEADLINE_RECENCY_DAYS, isArticleWithinDays } from '../../utils/articleDates';
import { EmptyState } from '../ui/EmptyState';

interface HomeSectionProps {
  articles: Article[];
  headlineArticles: Article[];
  todaysArticles: Article[];
  sources: RssSource[];
  latestSourceSyncAt: string | null;
}

interface ThemeSignal {
  theme: string;
  count: number;
  averageImpact: number;
  averageRelevance: number;
  latestArticle: Article;
}

const todayFormatter = new Intl.DateTimeFormat('en', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
});

const byRelevance = (first: Article, second: Article) =>
  second.score.relevance - first.score.relevance || second.score.impact - first.score.impact;

const byPublishedDate = (first: Article, second: Article) =>
  new Date(second.publishedAt).getTime() - new Date(first.publishedAt).getTime();

const withoutStories = (articles: Article[], usedIds: Set<string>) =>
  articles.filter((article) => !usedIds.has(article.id));

const scoreLabel = (label: string, value: number) => `${label} ${Math.round(value)}`;

const buildThemeSignals = (articles: Article[]) => {
  const signalGroups = new Map<string, Article[]>();

  articles.forEach((article) => {
    const articleThemes = article.themes.length > 0 ? article.themes : [article.sourceCategory].filter(Boolean);

    articleThemes.forEach((theme) => {
      const currentArticles = signalGroups.get(theme) ?? [];
      currentArticles.push(article);
      signalGroups.set(theme, currentArticles);
    });
  });

  return Array.from(signalGroups.entries())
    .map(([theme, themeArticles]): ThemeSignal => {
      const latestArticle = [...themeArticles].sort(byPublishedDate)[0];
      const averageImpact = themeArticles.reduce((total, article) => total + article.score.impact, 0) / themeArticles.length;
      const averageRelevance = themeArticles.reduce((total, article) => total + article.score.relevance, 0) / themeArticles.length;

      return {
        theme,
        count: themeArticles.length,
        averageImpact,
        averageRelevance,
        latestArticle,
      };
    })
    .sort((first, second) => second.count - first.count || second.averageImpact - first.averageImpact)
    .slice(0, 5);
};

const StoryMeta = ({ article }: { article: Article }) => (
  <div className="home-story-meta">
    <span>
      <RadioTower size={14} aria-hidden="true" />
      {article.sourceName}
    </span>
    <span>{formatRelativeTime(article.publishedAt)}</span>
  </div>
);

export const HomeSection = ({
  articles,
  headlineArticles,
  todaysArticles,
  sources,
  latestSourceSyncAt,
}: HomeSectionProps) => {
  const latestArticles = articles.filter((a) => isArticleWithinDays(a.publishedAt, HEADLINE_RECENCY_DAYS)).sort(byPublishedDate).slice(0, 8);
  const leadStory = headlineArticles[0] ?? latestArticles[0];

  if (!leadStory) {
    return (
      <EmptyState
        title="No home edition yet"
        description="Once parsed stories are available, your front page will assemble the latest, highest-impact, and most relevant signals here."
      />
    );
  }

  const usedStoryIds = new Set([leadStory.id]);
  const topHeadlines = withoutStories(headlineArticles, usedStoryIds).slice(0, 4);
  topHeadlines.forEach((article) => usedStoryIds.add(article.id));

  const impactStories = withoutStories(articles.filter((a) => isArticleWithinDays(a.publishedAt, HEADLINE_RECENCY_DAYS)).sort((first, second) => second.score.impact - first.score.impact), usedStoryIds).slice(0, 3);
  impactStories.forEach((article) => usedStoryIds.add(article.id));

  const relevanceStories = withoutStories(articles.filter((a) => isArticleWithinDays(a.publishedAt, HEADLINE_RECENCY_DAYS)).sort(byRelevance), usedStoryIds).slice(0, 4);
  const themeSignals = buildThemeSignals(articles.filter((a) => isArticleWithinDays(a.publishedAt, HEADLINE_RECENCY_DAYS)));
  const unreadTodayCount = todaysArticles.filter((article) => !article.isRead).length;

  return (
    <section className="home-section" aria-label="Home">
      <header className="home-masthead">
        <div>
          <span className="eyebrow">Home</span>
          <h1>Signal Desk</h1>
          <p>{todayFormatter.format(new Date())}</p>
        </div>
        <dl className="home-masthead__stats" aria-label="Home status">
          <div>
            <dt>Sources</dt>
            <dd>{formatCompactNumber(sources.length)}</dd>
          </div>
          <div>
            <dt>Unread today</dt>
            <dd>{formatCompactNumber(unreadTodayCount)}</dd>
          </div>
          <div>
            <dt>Last sync</dt>
            <dd>{latestSourceSyncAt ? formatSyncTime(latestSourceSyncAt) : 'Not yet'}</dd>
          </div>
        </dl>
      </header>

      <div className="home-frontpage">
        <a className="home-lead-story" href={leadStory.url} target="_blank" rel="noreferrer" aria-label={`Open ${leadStory.title}`}>
          <span className="home-lead-story__kicker">Top headline today</span>
          <div className="home-lead-story__content">
            <div className="home-section-label">
              <span>{leadStory.sourceCategory || leadStory.themes[0] || 'Top signal'}</span>
              <span>{scoreLabel('Impact', leadStory.score.impact)}</span>
            </div>
            <h2>{leadStory.title}</h2>
            <p>{leadStory.summary}</p>
            <div className="home-lead-story__scores" aria-label="Lead story scores">
              <span>
                <Gauge size={16} aria-hidden="true" />
                {scoreLabel('Overall impact', leadStory.score.impact)}
              </span>
              <span>
                <Sparkles size={16} aria-hidden="true" />
                {scoreLabel('Relevance to you', leadStory.score.relevance)}
              </span>
            </div>
          </div>
          <div className="home-lead-story__footer">
            <StoryMeta article={leadStory} />
            <span className="text-link">
              Open story
              <ExternalLink size={15} aria-hidden="true" />
            </span>
          </div>
        </a>

        <aside className="home-latest-feed" aria-label="Latest feed">
          <div className="home-panel-heading">
            <span className="eyebrow">Latest feed</span>
            <h2>Newest articles</h2>
          </div>
          <ol>
            {latestArticles.map((article) => (
              <li key={article.id} data-read={article.isRead}>
                <a href={article.url} target="_blank" rel="noreferrer">{article.title}</a>
                <span>{article.sourceName} · {formatRelativeTime(article.publishedAt)}</span>
              </li>
            ))}
          </ol>
        </aside>
      </div>

      <div className="home-news-grid">
        <section className="home-news-block home-news-block--wide" aria-label="Top headlines">
          <div className="home-panel-heading">
            <span className="eyebrow">Top headlines</span>
            <h2>Stories setting the pace</h2>
          </div>
          <div className="home-headline-grid">
            {topHeadlines.map((article, index) => (
              <a className="home-story-tile" href={article.url} target="_blank" rel="noreferrer" key={article.id} aria-label={`Open ${article.title}`}>
                <span className="home-story-rank">{index + 2}</span>
                <h3>{article.title}</h3>
                <p>{article.summary}</p>
                <StoryMeta article={article} />
              </a>
            ))}
          </div>
        </section>

        <section className="home-news-block" aria-label="Relevance to you">
          <div className="home-panel-heading">
            <span className="eyebrow">Relevance to you</span>
            <h2>Closest to your interests</h2>
          </div>
          <div className="home-compact-list">
            {relevanceStories.map((article) => (
              <a href={article.url} target="_blank" rel="noreferrer" key={article.id} aria-label={`Open ${article.title}`}>
                <strong>{article.title}</strong>
                <span>{scoreLabel('Relevance', article.score.relevance)} · {article.themes[0] ?? article.sourceCategory}</span>
              </a>
            ))}
          </div>
        </section>

        <section className="home-news-block" aria-label="Impact watch">
          <div className="home-panel-heading">
            <span className="eyebrow">Impact watch</span>
            <h2>High-consequence reads</h2>
          </div>
          <div className="home-compact-list home-compact-list--impact">
            {impactStories.map((article) => (
              <a href={article.url} target="_blank" rel="noreferrer" key={article.id} aria-label={`Open ${article.title}`}>
                <TrendingUp size={16} aria-hidden="true" />
                <div>
                  <strong>{article.title}</strong>
                  <span>{scoreLabel('Impact', article.score.impact)} · {article.sourceName}</span>
                </div>
              </a>
            ))}
          </div>
        </section>

        <section className="home-news-block home-news-block--wide" aria-label="Theme signals">
          <div className="home-panel-heading">
            <span className="eyebrow">Theme signals</span>
            <h2>Patterns across the desk</h2>
          </div>
          <div className="home-theme-grid">
            {themeSignals.map((signal) => (
              <a href={signal.latestArticle.url} target="_blank" rel="noreferrer" key={signal.theme} aria-label={`Open ${signal.latestArticle.title}`}>
                <Newspaper size={17} aria-hidden="true" />
                <div>
                  <strong>{signal.theme}</strong>
                  <span>{formatCompactNumber(signal.count)} stories · impact {Math.round(signal.averageImpact)} · relevance {Math.round(signal.averageRelevance)}</span>
                  <p>{signal.latestArticle.title}</p>
                </div>
              </a>
            ))}
          </div>
        </section>
      </div>
    </section>
  );
};