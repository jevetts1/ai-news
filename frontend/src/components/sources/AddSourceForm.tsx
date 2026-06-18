import { FormEvent, useState } from 'react';
import { Plus } from 'lucide-react';
import type { NewSourceInput } from '../../types/news';

interface AddSourceFormProps {
  sourceCategories: string[];
  onAddSource: (input: NewSourceInput) => Promise<void>;
}

export const AddSourceForm = ({ sourceCategories, onAddSource }: AddSourceFormProps) => {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [categoryHint, setCategoryHint] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!name.trim() || !url.trim()) {
      return;
    }

    setIsSaving(true);
    await onAddSource({ name: name.trim(), url: url.trim(), categoryHint: categoryHint.trim() });
    setName('');
    setUrl('');
    setCategoryHint('');
    setIsSaving(false);
  };

  return (
    <form className="source-form" onSubmit={handleSubmit}>
      <label>
        Feed name
        <input value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Politics" />
      </label>
      <label>
        RSS URL
        <input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://example.com/rss.xml" type="url" />
      </label>
      <label>
        Source category
        <select
          value={categoryHint}
          onChange={(event) => setCategoryHint(event.target.value)}
        >
          <option value="">All</option>
          {sourceCategories.map((category) => (
            <option value={category} key={category}>
              {category}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className="primary-button" disabled={isSaving}>
        <Plus size={16} aria-hidden="true" />
        {isSaving ? 'Adding' : 'Add feed'}
      </button>
    </form>
  );
};
