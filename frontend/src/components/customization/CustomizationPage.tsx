import { FormEvent, KeyboardEvent, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Plus, Save, Trash2 } from 'lucide-react';
import { MINIMUM_INTERESTS, defaultNewsInterests } from '../../data/defaultInterests';
import type { UserInterestProfile } from '../../types/preferences';

interface CustomizationPageProps {
  profile: UserInterestProfile;
  error: string | null;
  onSave: (themes: string[], summary: string, sourceCategories: string[]) => Promise<void>;
  onDirtyChange?: (isDirty: boolean) => void;
}

const normalizeLabel = (label: string) =>
  label.trim().replace(/\s+/g, ' ').replace(/^./, (character) => character.toUpperCase());

const addUnique = (items: string[], item: string) => {
  const normalized = normalizeLabel(item);

  if (!normalized || items.some((currentItem) => currentItem.toLowerCase() === normalized.toLowerCase())) {
    return items;
  }

  return [...items, normalized];
};

const arraysMatch = (first: string[], second: string[]) =>
  first.length === second.length && first.every((item, index) => item === second[index]);

export const CustomizationPage = ({ profile, error, onSave, onDirtyChange }: CustomizationPageProps) => {
  const [themes, setThemes] = useState(profile.interests);
  const [sourceCategories, setSourceCategories] = useState(profile.sourceCategories);
  const [summary, setSummary] = useState(profile.interestSummary);
  const [customTheme, setCustomTheme] = useState('');
  const [customCategory, setCustomCategory] = useState('');
  const [themeSearch, setThemeSearch] = useState('');
  const [categorySearch, setCategorySearch] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setThemes(profile.interests);
    setSourceCategories(profile.sourceCategories);
    setSummary(profile.interestSummary);
  }, [profile]);

  const customThemes = useMemo(
    () => themes.filter((theme) => !defaultNewsInterests.includes(theme)),
    [themes],
  );
  const visibleDefaultThemes = useMemo(
    () => defaultNewsInterests.filter((theme) => theme.toLowerCase().includes(themeSearch.trim().toLowerCase())),
    [themeSearch],
  );
  const visibleSourceCategories = useMemo(
    () => sourceCategories.filter((category) => category.toLowerCase().includes(categorySearch.trim().toLowerCase())),
    [categorySearch, sourceCategories],
  );
  const remainingThemeCount = Math.max(MINIMUM_INTERESTS - themes.length, 0);
  const hasUnsavedChanges = useMemo(
    () =>
      summary !== profile.interestSummary ||
      !arraysMatch(themes, profile.interests) ||
      !arraysMatch(sourceCategories, profile.sourceCategories),
    [profile, sourceCategories, summary, themes],
  );
  const canSave = themes.length >= MINIMUM_INTERESTS;

  useEffect(() => {
    onDirtyChange?.(hasUnsavedChanges);

    return () => onDirtyChange?.(false);
  }, [hasUnsavedChanges, onDirtyChange]);

  useEffect(() => {
    if (!hasUnsavedChanges) {
      return undefined;
    }

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  const toggleTheme = (theme: string) => {
    setThemes((currentThemes) =>
      currentThemes.includes(theme)
        ? currentThemes.filter((currentTheme) => currentTheme !== theme)
        : [...currentThemes, theme],
    );
  };

  const addTheme = () => {
    setThemes((currentThemes) => addUnique(currentThemes, customTheme));
    setCustomTheme('');
  };

  const addCategory = () => {
    setSourceCategories((currentCategories) => addUnique(currentCategories, customCategory));
    setCustomCategory('');
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>, onEnter: () => void) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      onEnter();
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!canSave) {
      return;
    }

    setIsSaving(true);
    try {
      await onSave(themes, summary, sourceCategories);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form className="customization-layout" onSubmit={handleSubmit}>
      <header className="customization-actions customization-actions--top customization-panel--wide">
        <div className="customization-actions__copy">
          <span>Preferences</span>
          <h2>Shape how Signal Desk scores your feed</h2>
          <p>Themes affect article relevance, source groups create separate brief tabs, and notes give the model extra context when ranking stories.</p>
          {hasUnsavedChanges ? (
            <p className="customization-warning" role="alert">
              <AlertTriangle size={15} aria-hidden="true" />
              Unsaved changes
            </p>
          ) : null}
        </div>
        <button type="submit" className="primary-button" disabled={!canSave || isSaving}>
          <Save size={16} aria-hidden="true" />
          {isSaving ? 'Saving' : 'Save preferences'}
        </button>
      </header>

      <section className="customization-panel" aria-label="Theme preferences">
        <div className="customization-panel__header">
          <span className="eyebrow">Themes</span>
          <h2>Scoring interests</h2>
          <p className="customization-theme-count">
            <span>{themes.length} themes selected</span>
            {remainingThemeCount > 0 ? <strong>{remainingThemeCount} more required</strong> : null}
          </p>
        </div>

        <label className="customization-field customization-field--compact">
          Find themes
          <input
            value={themeSearch}
            onChange={(event) => setThemeSearch(event.target.value)}
            placeholder="Search default themes"
          />
        </label>

        <div className="interest-grid" aria-label="Available themes">
          {visibleDefaultThemes.map((theme) => {
            const isSelected = themes.includes(theme);

            return (
              <button
                type="button"
                className={isSelected ? 'interest-pill is-selected' : 'interest-pill'}
                key={theme}
                aria-pressed={isSelected}
                onClick={() => toggleTheme(theme)}
              >
                {isSelected ? <Check size={15} aria-hidden="true" /> : null}
                {theme}
              </button>
            );
          })}
        </div>

        <label className="customization-field">
          Custom theme
          <div className="custom-interest__row">
            <input
              value={customTheme}
              onChange={(event) => setCustomTheme(event.target.value)}
              onKeyDown={(event) => handleKeyDown(event, addTheme)}
              placeholder="Add a theme"
            />
            <button type="button" className="ghost-button" onClick={addTheme}>
              <Plus size={15} aria-hidden="true" />
              Add
            </button>
          </div>
        </label>

        {customThemes.length > 0 ? (
          <div className="editable-chip-list" aria-label="Custom themes">
            {customThemes.map((theme) => (
              <button type="button" key={theme} onClick={() => toggleTheme(theme)}>
                {theme}
                <Trash2 size={14} aria-hidden="true" />
              </button>
            ))}
          </div>
        ) : null}
      </section>

      <section className="customization-panel" aria-label="Source categories">
        <div className="customization-panel__header">
          <span className="eyebrow">Categories</span>
          <h2>Source groups</h2>
          <p>{sourceCategories.length} saved</p>
        </div>

        <label className="customization-field">
          New source category
          <div className="custom-interest__row">
            <input
              value={customCategory}
              onChange={(event) => setCustomCategory(event.target.value)}
              onKeyDown={(event) => handleKeyDown(event, addCategory)}
              placeholder="e.g. Technology news"
            />
            <button type="button" className="ghost-button" onClick={addCategory}>
              <Plus size={15} aria-hidden="true" />
              Add
            </button>
          </div>
        </label>

        {sourceCategories.length > 8 ? (
          <label className="customization-field customization-field--compact">
            Find categories
            <input
              value={categorySearch}
              onChange={(event) => setCategorySearch(event.target.value)}
              placeholder="Search saved groups"
            />
          </label>
        ) : null}

        {sourceCategories.length > 0 ? (
          <div className="editable-chip-list" aria-label="Saved source categories">
            {visibleSourceCategories.map((category) => (
              <button
                type="button"
                key={category}
                onClick={() => setSourceCategories((currentCategories) => currentCategories.filter((currentCategory) => currentCategory !== category))}
              >
                {category}
                <Trash2 size={14} aria-hidden="true" />
              </button>
            ))}
          </div>
        ) : (
          <p className="customization-empty">Sources without a selected category stay in All.</p>
        )}
      </section>

      <section className="customization-panel customization-panel--wide" aria-label="User summary">
        <div className="customization-panel__header">
          <span className="eyebrow">Summary</span>
          <h2>User context</h2>
        </div>
        <label className="customization-field">
          Relevance notes
          <textarea
            value={summary}
            onChange={(event) => setSummary(event.target.value)}
            placeholder="Describe the kinds of stories, regions, companies, teams, risks, or themes you care about most."
            rows={6}
          />
        </label>
      </section>

      {error ? <div className="auth-error customization-panel--wide">{error}</div> : null}
    </form>
  );
};