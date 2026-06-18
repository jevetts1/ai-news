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
