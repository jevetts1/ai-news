import { Activity, Clock, History, Target } from 'lucide-react';
import type { SortOption } from '../../types/news';
import { formatCompactNumber } from '../../utils/formatters';

interface ArticleSortControlProps {
  value: SortOption;
  resultCount: number;
  onChange: (value: SortOption) => void;
}

const sortOptions = [
  { value: 'impact', label: 'Impact', detail: 'Highest signal', icon: Activity, tone: 'impact' },
  { value: 'relevance', label: 'Relevance', detail: 'Best fit for you', icon: Target, tone: 'relevance' },
  { value: 'newest', label: 'Newest', detail: 'Latest first', icon: Clock, tone: 'time' },
  { value: 'oldest', label: 'Oldest', detail: 'Earliest first', icon: History, tone: 'time' },
] satisfies Array<{
  value: SortOption;
  label: string;
  detail: string;
  icon: typeof Activity;
  tone: 'impact' | 'relevance' | 'time';
}>;

export const ArticleSortControl = ({ value, resultCount, onChange }: ArticleSortControlProps) => (
  <section className="article-sort" aria-label="Sort articles">
    <div className="article-sort__header">
      <span className="eyebrow">Sort feed</span>
      <strong>{formatCompactNumber(resultCount)} visible</strong>
    </div>
    <div className="article-sort__options" role="radiogroup" aria-label="Article sort order">
      {sortOptions.map(({ value: optionValue, label, detail, icon: Icon, tone }) => (
        <button
          type="button"
          className="article-sort__option"
          data-active={value === optionValue}
          data-tone={tone}
          role="radio"
          aria-checked={value === optionValue}
          onClick={() => onChange(optionValue)}
          key={optionValue}
        >
          <Icon size={17} aria-hidden="true" />
          <span>
            <strong>{label}</strong>
            <small>{detail}</small>
          </span>
        </button>
      ))}
    </div>
  </section>
);