import { RotateCcw, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { NewsFilters as NewsFiltersType } from '../../types/news';
import { formatCompactNumber } from '../../utils/formatters';

interface NewsFiltersProps {
  filters: NewsFiltersType;
  resultCount: number;
  sourceCategories: string[];
  themes: string[];
  onChange: (filters: NewsFiltersType) => void;
  onReset: () => void;
}

export const NewsFilters = ({ filters, resultCount, sourceCategories, themes, onChange, onReset }: NewsFiltersProps) => {
  const [categorySearch, setCategorySearch] = useState('');
  const [themeSearch, setThemeSearch] = useState('');
  const update = <Key extends keyof NewsFiltersType>(key: Key, value: NewsFiltersType[Key]) => {
    onChange({ ...filters, [key]: value });
  };
  const visibleCategories = useMemo(
    () => sourceCategories.filter((category) => category.toLowerCase().includes(categorySearch.trim().toLowerCase())),
    [categorySearch, sourceCategories],
  );
  const visibleThemes = useMemo(
    () => themes.filter((theme) => theme.toLowerCase().includes(themeSearch.trim().toLowerCase())),
    [themeSearch, themes],
  );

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
          {sourceCategories.length > 12 ? (
            <input
              className="filter-option-search"
              value={categorySearch}
              onChange={(event) => setCategorySearch(event.target.value)}
              placeholder="Find a category"
              aria-label="Find a source category"
            />
          ) : null}
          <select value={filters.sourceCategory} onChange={(event) => update('sourceCategory', event.target.value)}>
            <option value="All">All categories</option>
            {visibleCategories.map((category) => (
              <option value={category} key={category}>
                {category}
              </option>
            ))}
          </select>
        </label>

        <label>
          Theme
          {themes.length > 12 ? (
            <input
              className="filter-option-search"
              value={themeSearch}
              onChange={(event) => setThemeSearch(event.target.value)}
              placeholder="Find a theme"
              aria-label="Find a theme"
            />
          ) : null}
          <select value={filters.theme} onChange={(event) => update('theme', event.target.value)}>
            <option value="All">All themes</option>
            {visibleThemes.map((theme) => (
              <option value={theme} key={theme}>
                {theme}
              </option>
            ))}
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
        <span>{formatCompactNumber(resultCount)} visible</span>
        <button type="button" className="ghost-button" onClick={onReset}>
          <RotateCcw size={15} aria-hidden="true" />
          Reset
        </button>
      </div>
    </section>
  );
};
