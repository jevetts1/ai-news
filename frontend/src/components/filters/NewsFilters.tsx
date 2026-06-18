import { RotateCcw, Search } from 'lucide-react';
import type { NewsFilters as NewsFiltersType } from '../../types/news';

interface NewsFiltersProps {
  filters: NewsFiltersType;
  resultCount: number;
  sourceCategories: string[];
  themes: string[];
  onChange: (filters: NewsFiltersType) => void;
  onReset: () => void;
}

export const NewsFilters = ({ filters, resultCount, sourceCategories, themes, onChange, onReset }: NewsFiltersProps) => {
  const update = <Key extends keyof NewsFiltersType>(key: Key, value: NewsFiltersType[Key]) => {
    onChange({ ...filters, [key]: value });
  };

  return (
    <section className="filter-panel" aria-label="Article filters">
      <div className="search-field">
        <Search size={18} aria-hidden="true" />
        <input
          value={filters.query}
          onChange={(event) => update('query', event.target.value)}
          placeholder="Search stories, sources, tags"
          aria-label="Search stories"
        />
      </div>

      <div className="filter-grid">
        <label>
          Source category
          <select value={filters.sourceCategory} onChange={(event) => update('sourceCategory', event.target.value)}>
            <option value="All">All categories</option>
            {sourceCategories.map((category) => (
              <option value={category} key={category}>
                {category}
              </option>
            ))}
          </select>
        </label>

        <label>
          Theme
          <select value={filters.theme} onChange={(event) => update('theme', event.target.value)}>
            <option value="All">All themes</option>
            {themes.map((theme) => (
              <option value={theme} key={theme}>
                {theme}
              </option>
            ))}
          </select>
        </label>

        <label>
          Sort
          <select value={filters.sortBy} onChange={(event) => update('sortBy', event.target.value as NewsFiltersType['sortBy'])}>
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="impact">Overall impact</option>
            <option value="relevance">Relevance to you</option>
          </select>
        </label>

        <label>
          Read state
          <select value={filters.readFilter} onChange={(event) => update('readFilter', event.target.value as NewsFiltersType['readFilter'])}>
            <option value="all">All stories</option>
            <option value="unread">Unread only</option>
            <option value="read">Read only</option>
          </select>
        </label>
      </div>

      <div className="slider-row">
        <label>
          Min overall impact <strong>{filters.minimumImpact}</strong>
          <input
            type="range"
            min="0"
            max="100"
            value={filters.minimumImpact}
            onChange={(event) => update('minimumImpact', Number(event.target.value))}
          />
        </label>
        <label>
          Min relevance to you <strong>{filters.minimumRelevance}</strong>
          <input
            type="range"
            min="0"
            max="100"
            value={filters.minimumRelevance}
            onChange={(event) => update('minimumRelevance', Number(event.target.value))}
          />
        </label>
      </div>

      <div className="filter-panel__footer">
        <span>{resultCount} visible</span>
        <button type="button" className="ghost-button" onClick={onReset}>
          <RotateCcw size={15} aria-hidden="true" />
          Reset
        </button>
      </div>
    </section>
  );
};
