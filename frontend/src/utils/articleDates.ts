import type { Article } from '../types/news';

export const isSameLocalDay = (firstDate: Date, secondDate: Date) =>
  firstDate.getFullYear() === secondDate.getFullYear() &&
  firstDate.getMonth() === secondDate.getMonth() &&
  firstDate.getDate() === secondDate.getDate();

export const isArticleFromToday = (article: Article, now = new Date()) =>
  isSameLocalDay(new Date(article.publishedAt), now);

export const byNewest = (first: Article, second: Article) =>
  new Date(second.publishedAt).getTime() - new Date(first.publishedAt).getTime();

export const byImpact = (first: Article, second: Article) =>
  second.score.impact - first.score.impact;

export const HEADLINE_RECENCY_DAYS = 3;

export const isArticleWithinDays = (publishedAt: string, days: number, now = new Date()) => {
  const publishedDate = new Date(publishedAt);
  return !Number.isNaN(publishedDate.getTime()) && now.getTime() - publishedDate.getTime() <= days * 24 * 60 * 60 * 1000;
};
