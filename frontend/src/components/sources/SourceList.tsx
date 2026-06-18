import { Check, Pencil, Power, Rss, Save, Trash2, X } from 'lucide-react';
import { FormEvent, useState } from 'react';
import type { NewSourceInput, RssSource } from '../../types/news';
import { formatSyncTime } from '../../utils/formatters';
import { ScoreMeter } from '../ui/ScoreMeter';

interface SourceListProps {
  sources: RssSource[];
  sourceCategories: string[];
  onToggleSource: (sourceId: string) => void;
  onCategoryChange: (sourceId: string, categoryHint: string) => void;
  onUpdateSource: (sourceId: string, input: NewSourceInput) => Promise<void>;
  onDeleteSource: (sourceId: string) => Promise<void>;
}

const categoryOptions = (sourceCategories: string[], currentCategory: string) => [
  '',
  ...sourceCategories,
  ...(currentCategory && !sourceCategories.includes(currentCategory) ? [currentCategory] : []),
];

const categoryLabel = (category: string) => category || 'All';

interface SourceCardProps extends Omit<SourceListProps, 'sources'> {
  source: RssSource;
}

const SourceCard = ({
  source,
  sourceCategories,
  onToggleSource,
  onCategoryChange,
  onUpdateSource,
  onDeleteSource,
}: SourceCardProps) => {
  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(source.name);
  const [url, setUrl] = useState(source.url);
  const [categoryHint, setCategoryHint] = useState(source.categoryHint);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const resetDraft = () => {
    setName(source.name);
    setUrl(source.url);
    setCategoryHint(source.categoryHint);
  };

  const handleCancel = () => {
    resetDraft();
    setIsEditing(false);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!name.trim() || !url.trim()) {
      return;
    }

    setIsSaving(true);
    try {
      await onUpdateSource(source.id, {
        name: name.trim(),
        url: url.trim(),
        categoryHint: categoryHint.trim(),
      });
      setIsEditing(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(`Delete ${source.name}? Articles already parsed from this source will stay in the backlog.`)) {
      return;
    }

    setIsDeleting(true);
    try {
      await onDeleteSource(source.id);
    } finally {
      setIsDeleting(false);
    }
  };

  if (isEditing) {
    return (
      <article className="source-card" data-enabled={source.enabled}>
        <form className="source-card__edit" onSubmit={handleSubmit}>
          <div className="source-card__header">
            <div className="source-card__icon">
              <Rss size={18} aria-hidden="true" />
            </div>
            <div>
              <h2>Edit source</h2>
              <p>{source.url}</p>
            </div>
            <div className="source-card__actions">
              <button type="submit" className="icon-button" disabled={isSaving} aria-label="Save source" title="Save source">
                <Save size={17} aria-hidden="true" />
              </button>
              <button type="button" className="icon-button" onClick={handleCancel} aria-label="Cancel edit" title="Cancel edit">
                <X size={17} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="source-card__edit-grid">
            <label>
              Feed name
              <input value={name} onChange={(event) => setName(event.target.value)} />
            </label>
            <label>
              RSS URL
              <input value={url} onChange={(event) => setUrl(event.target.value)} type="url" />
            </label>
          </div>

          <div className="source-card__category-picker" aria-label="Source category">
            {categoryOptions(sourceCategories, categoryHint).map((category) => {
              const isSelected = categoryHint === category;

              return (
                <button
                  type="button"
                  className={isSelected ? 'category-chip is-selected' : 'category-chip'}
                  key={category || 'all'}
                  aria-pressed={isSelected}
                  onClick={() => setCategoryHint(category)}
                >
                  {isSelected ? <Check size={14} aria-hidden="true" /> : null}
                  {categoryLabel(category)}
                </button>
              );
            })}
          </div>
        </form>
      </article>
    );
  }

  return (
    <article className="source-card" data-enabled={source.enabled}>
      <div className="source-card__header">
        <div className="source-card__icon">
          <Rss size={18} aria-hidden="true" />
        </div>
        <div>
          <h2>{source.name}</h2>
          <p>{source.url}</p>
        </div>
        <div className="source-card__actions">
          <button
            type="button"
            className="icon-button"
            onClick={() => setIsEditing(true)}
            aria-label={`Edit ${source.name}`}
            title="Edit source"
          >
            <Pencil size={17} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-button"
            onClick={() => onToggleSource(source.id)}
            aria-label={`${source.enabled ? 'Disable' : 'Enable'} ${source.name}`}
            title={`${source.enabled ? 'Disable' : 'Enable'} feed`}
          >
            <Power size={17} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-button icon-button--danger"
            onClick={handleDelete}
            disabled={isDeleting}
            aria-label={`Delete ${source.name}`}
            title="Delete source"
          >
            <Trash2 size={17} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="source-card__details">
        <div className="source-card__category-picker" aria-label={`Category for ${source.name}`}>
          {categoryOptions(sourceCategories, source.categoryHint).map((category) => {
            const isSelected = source.categoryHint === category;

            return (
              <button
                type="button"
                className={isSelected ? 'category-chip is-selected' : 'category-chip'}
                key={category || 'all'}
                aria-pressed={isSelected}
                onClick={() => onCategoryChange(source.id, category)}
              >
                {isSelected ? <Check size={14} aria-hidden="true" /> : null}
                {categoryLabel(category)}
              </button>
            );
          })}
        </div>
        <span>{source.storyCount} stories</span>
        <span>Synced {formatSyncTime(source.lastSyncedAt)}</span>
      </div>
      <ScoreMeter label="Avg relevance to you" value={source.averageRelevance} tone="relevance" />
    </article>
  );
};

export const SourceList = ({ sources, sourceCategories, onToggleSource, onCategoryChange, onUpdateSource, onDeleteSource }: SourceListProps) => (
  <section className="source-list" aria-label="RSS source list">
    {sources.map((source) => (
      <SourceCard
        key={source.id}
        source={source}
        sourceCategories={sourceCategories}
        onToggleSource={onToggleSource}
        onCategoryChange={onCategoryChange}
        onUpdateSource={onUpdateSource}
        onDeleteSource={onDeleteSource}
      />
    ))}
  </section>
);
