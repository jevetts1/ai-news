import { FormEvent, KeyboardEvent, useMemo, useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { MINIMUM_INTERESTS, defaultNewsInterests } from '../../data/defaultInterests';
import { BrandMark } from '../ui/BrandMark';

interface InterestOnboardingProps {
  error: string | null;
  onSave: (interests: string[], interestSummary: string) => Promise<void>;
}

const normalizeInterest = (interest: string) =>
  interest.trim().replace(/\s+/g, ' ').replace(/^./, (character) => character.toUpperCase());

export const InterestOnboarding = ({ error, onSave }: InterestOnboardingProps) => {
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [customInterest, setCustomInterest] = useState('');
  const [interestSummary, setInterestSummary] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const remainingCount = Math.max(MINIMUM_INTERESTS - selectedInterests.length, 0);
  const canContinue = selectedInterests.length >= MINIMUM_INTERESTS;

  const customInterests = useMemo(
    () => selectedInterests.filter((interest) => !defaultNewsInterests.includes(interest)),
    [selectedInterests],
  );

  const toggleInterest = (interest: string) => {
    setSelectedInterests((currentInterests) =>
      currentInterests.includes(interest)
        ? currentInterests.filter((currentInterest) => currentInterest !== interest)
        : [...currentInterests, interest],
    );
  };

  const addCustomInterest = () => {
    const nextInterest = normalizeInterest(customInterest);

    if (!nextInterest) {
      return;
    }

    setSelectedInterests((currentInterests) => {
      const alreadySelected = currentInterests.some(
        (interest) => interest.toLowerCase() === nextInterest.toLowerCase(),
      );

      return alreadySelected ? currentInterests : [...currentInterests, nextInterest];
    });
    setCustomInterest('');
  };

  const handleCustomKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      addCustomInterest();
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!canContinue) {
      return;
    }

    setIsSaving(true);
    await onSave(selectedInterests, interestSummary);
    setIsSaving(false);
  };

  return (
    <main className="onboarding-page">
      <form className="interest-panel" onSubmit={handleSubmit}>
        <header className="interest-panel__header">
          <div className="brand__icon">
            <BrandMark />
          </div>
          <span className="eyebrow">Personalize your feed</span>
          <h1>Choose the news you want scored first</h1>
          <p>{remainingCount > 0 ? `${remainingCount} more required` : 'Ready to build your workspace'}</p>
        </header>

        <section className="interest-grid" aria-label="Default news interests">
          {defaultNewsInterests.map((interest) => {
            const isSelected = selectedInterests.includes(interest);

            return (
              <button
                type="button"
                className={isSelected ? 'interest-pill is-selected' : 'interest-pill'}
                key={interest}
                aria-pressed={isSelected}
                onClick={() => toggleInterest(interest)}
              >
                {isSelected ? <Check size={15} aria-hidden="true" /> : null}
                {interest}
              </button>
            );
          })}
        </section>

        <section className="custom-interest" aria-label="Custom interests">
          <label>
            Custom theme
            <div className="custom-interest__row">
              <input
                value={customInterest}
                onChange={(event) => setCustomInterest(event.target.value)}
                onKeyDown={handleCustomKeyDown}
                placeholder="Add your own theme"
              />
              <button type="button" className="ghost-button" onClick={addCustomInterest}>
                <Plus size={15} aria-hidden="true" />
                Add
              </button>
            </div>
          </label>

          {customInterests.length > 0 ? (
            <div className="custom-interest__selected">
              {customInterests.map((interest) => (
                <button type="button" key={interest} onClick={() => toggleInterest(interest)}>
                  {interest}
                </button>
              ))}
            </div>
          ) : null}
        </section>

        <section className="interest-summary" aria-label="News relevance summary">
          <label>
            Relevance notes
            <textarea
              value={interestSummary}
              onChange={(event) => setInterestSummary(event.target.value)}
              placeholder="Optional: describe the kinds of stories, regions, companies, teams, risks, or themes you care about most."
              rows={5}
            />
          </label>
        </section>

        {error ? <div className="auth-error">{error}</div> : null}

        <footer className="interest-panel__footer">
          <span>{selectedInterests.length} selected</span>
          <button type="submit" className="primary-button" disabled={!canContinue || isSaving}>
            {isSaving ? 'Saving' : 'Continue'}
          </button>
        </footer>
      </form>
    </main>
  );
};
