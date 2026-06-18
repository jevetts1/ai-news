import { Power, Rss } from 'lucide-react';
import type { RssSource } from '../../types/news';
import { formatSyncTime } from '../../utils/formatters';
import { ScoreMeter } from '../ui/ScoreMeter';

interface SourceListProps {
  sources: RssSource[];
  sourceCategories: string[];
  onToggleSource: (sourceId: string) => void;
  onCategoryChange: (sourceId: string, categoryHint: string) => void;
}

export const SourceList = ({ sources, sourceCategories, onToggleSource, onCategoryChange }: SourceListProps) => (
  <section className="source-list" aria-label="RSS source list">
    {sources.map((source) => (
      <article className="source-card" key={source.id} data-enabled={source.enabled}>
        <div className="source-card__header">
          <div className="source-card__icon">
            <Rss size={18} aria-hidden="true" />
          </div>
          <div>
            <h2>{source.name}</h2>
            <p>{source.url}</p>
          </div>
          <button
            type="button"
            className="icon-button"
            onClick={() => onToggleSource(source.id)}
            aria-label={`${source.enabled ? 'Disable' : 'Enable'} ${source.name}`}
            title={`${source.enabled ? 'Disable' : 'Enable'} feed`}
          >
            <Power size={17} aria-hidden="true" />
          </button>
        </div>
        <div className="source-card__details">
          <label className="source-card__category">
            Source category
            <select value={source.categoryHint} onChange={(event) => onCategoryChange(source.id, event.target.value)}>
              <option value="">All</option>
              {source.categoryHint && !sourceCategories.includes(source.categoryHint) ? (
                <option value={source.categoryHint}>{source.categoryHint}</option>
              ) : null}
              {sourceCategories.map((category) => (
                <option value={category} key={category}>
                  {category}
                </option>
              ))}
            </select>
          </label>
          <span>{source.storyCount} stories</span>
          <span>Synced {formatSyncTime(source.lastSyncedAt)}</span>
        </div>
        <ScoreMeter label="Avg relevance to you" value={source.averageRelevance} tone="relevance" />
      </article>
    ))}
  </section>
);
