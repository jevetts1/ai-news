import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SourceList } from './SourceList';
import type { RssSource } from '../../types/news';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function createSource(overrides: Partial<RssSource> = {}): RssSource {
  return {
    id: 'source-1',
    name: 'Test Source',
    url: 'https://example.com/rss.xml',
    categoryHint: 'Technology',
    enabled: true,
    lastSyncedAt: new Date('2025-01-15T10:00:00Z').toISOString(),
    storyCount: 42,
    averageRelevance: 85,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Suite
// ---------------------------------------------------------------------------

describe('SourceList', () => {
  const onToggleSource = vi.fn();
  const onCategoryChange = vi.fn();
  const onUpdateSource = vi.fn(() => Promise.resolve());
  const onDeleteSource = vi.fn(() => Promise.resolve());
  const onSelectSource = vi.fn();
  const onSyncSource = vi.fn();

  const defaultProps = {
    sources: [createSource()],
    sourceCategories: ['Technology', 'Science', 'Business'],
    onToggleSource,
    onCategoryChange,
    onUpdateSource,
    onDeleteSource,
    onSelectSource,
    onSyncSource,
    syncingSourceId: null as string | null,
    isSyncing: false,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // -----------------------------------------------------------------------
  // Basic rendering
  // -----------------------------------------------------------------------

  it('renders source names and URLs', () => {
    render(<SourceList {...defaultProps} />);
    expect(screen.getByText('Test Source')).toBeInTheDocument();
    expect(screen.getByText('https://example.com/rss.xml')).toBeInTheDocument();
  });

  it('renders multiple sources', () => {
    const sources = [
      createSource({ id: 's1', name: 'First Source', url: 'https://a.com/rss' }),
      createSource({ id: 's2', name: 'Second Source', url: 'https://b.com/rss' }),
    ];
    render(<SourceList {...defaultProps} sources={sources} />);
    expect(screen.getByText('First Source')).toBeInTheDocument();
    expect(screen.getByText('Second Source')).toBeInTheDocument();
    expect(screen.getByText('https://a.com/rss')).toBeInTheDocument();
    expect(screen.getByText('https://b.com/rss')).toBeInTheDocument();
  });

  it('shows story counts for each source', () => {
    const sources = [
      createSource({ id: 's1', storyCount: 42 }),
      createSource({ id: 's2', storyCount: 1300 }),
    ];
    render(<SourceList {...defaultProps} sources={sources} />);
    expect(screen.getByText('42 stories')).toBeInTheDocument();
    expect(screen.getByText('1.3k stories')).toBeInTheDocument();
  });

  it('shows source category chips with selected indicators', () => {
    render(<SourceList {...defaultProps} />);
    const chip = screen.getByRole('button', { name: 'Technology' });
    expect(chip).toBeInTheDocument();
    expect(chip).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows all category options from sourceCategories prop', () => {
    render(<SourceList {...defaultProps} />);
    expect(screen.getByRole('button', { name: 'All' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Technology' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Science' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Business' })).toBeInTheDocument();
  });

  it('shows the ScoreMeter with average relevance', () => {
    render(<SourceList {...defaultProps} />);
    expect(screen.getByText('Avg relevance to you')).toBeInTheDocument();
    expect(screen.getByText('85')).toBeInTheDocument();
  });

  // -----------------------------------------------------------------------
  // Enable / disable toggle
  // -----------------------------------------------------------------------

  it('calls onToggleSource when enable/disable toggle is clicked', async () => {
    const user = userEvent.setup();
    render(<SourceList {...defaultProps} />);
    await user.click(screen.getByRole('button', { name: /disable test source/i }));
    expect(onToggleSource).toHaveBeenCalledWith('source-1');
  });

  it('shows "Enable" for a disabled source', () => {
    render(<SourceList {...defaultProps} sources={[createSource({ enabled: false })]} />);
    expect(screen.getByRole('button', { name: /enable test source/i })).toBeInTheDocument();
  });

  it('shows "Pause" for an enabled source', () => {
    render(<SourceList {...defaultProps} sources={[createSource({ enabled: true })]} />);
    expect(screen.getByRole('button', { name: /disable test source/i })).toBeInTheDocument();
  });

  // -----------------------------------------------------------------------
  // Source selection
  // -----------------------------------------------------------------------

  it('calls onSelectSource when the source card main area is clicked', async () => {
    const user = userEvent.setup();
    render(<SourceList {...defaultProps} />);
    const mainButton = screen.getByRole('button', { name: /view feed/i });
    await user.click(mainButton);
    expect(onSelectSource).toHaveBeenCalledWith('source-1');
  });

  // -----------------------------------------------------------------------
  // Sync / parse button
  // -----------------------------------------------------------------------

  it('calls onSyncSource when parse button is clicked', async () => {
    const user = userEvent.setup();
    render(<SourceList {...defaultProps} />);
    await user.click(screen.getByRole('button', { name: /parse test source/i }));
    expect(onSyncSource).toHaveBeenCalledWith('source-1');
  });

  it('shows syncing indicator when source id matches syncingSourceId', () => {
    render(<SourceList {...defaultProps} syncingSourceId="source-1" />);
    expect(screen.getByText('Syncing this source')).toBeInTheDocument();
    expect(screen.getByText('Parsing')).toBeInTheDocument();
  });

  // -----------------------------------------------------------------------
  // Category change
  // -----------------------------------------------------------------------

  it('calls onCategoryChange when a different category chip is clicked', async () => {
    const user = userEvent.setup();
    render(<SourceList {...defaultProps} />);
    await user.click(screen.getByRole('button', { name: 'Science' }));
    expect(onCategoryChange).toHaveBeenCalledWith('source-1', 'Science');
  });

  it('calls onCategoryChange with empty string when "All" chip is clicked', async () => {
    const user = userEvent.setup();
    render(<SourceList {...defaultProps} />);
    await user.click(screen.getByRole('button', { name: 'All' }));
    expect(onCategoryChange).toHaveBeenCalledWith('source-1', '');
  });

  // -----------------------------------------------------------------------
  // Last synced time
  // -----------------------------------------------------------------------

  it('shows last synced time text', () => {
    render(<SourceList {...defaultProps} />);
    expect(screen.getByText(/last synced/i)).toBeInTheDocument();
  });

  it('shows "Not yet" when source has never been synced', () => {
    render(<SourceList {...defaultProps} sources={[createSource({ lastSyncedAt: null })]} />);
    expect(screen.getByText(/Not yet/)).toBeInTheDocument();
  });

  // -----------------------------------------------------------------------
  // Edit mode
  // -----------------------------------------------------------------------

  it('enters edit mode when edit button is clicked', async () => {
    const user = userEvent.setup();
    render(<SourceList {...defaultProps} />);
    await user.click(screen.getByRole('button', { name: /edit test source/i }));
    expect(screen.getByRole('button', { name: 'Save source' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel edit' })).toBeInTheDocument();
  });

  it('edit mode shows pre-populated name, URL and category fields', async () => {
    const user = userEvent.setup();
    const source = createSource({
      name: 'My Feed',
      url: 'https://example.com/feed.xml',
      categoryHint: 'Science',
    });
    render(<SourceList {...defaultProps} sources={[source]} />);
    await user.click(screen.getByRole('button', { name: /edit my feed/i }));

    expect(screen.getByDisplayValue('My Feed')).toBeInTheDocument();
    expect(screen.getByDisplayValue('https://example.com/feed.xml')).toBeInTheDocument();
    // The category chip for "Science" should be selected in edit mode
    const scienceChip = screen.getByRole('button', { name: 'Science' });
    expect(scienceChip).toHaveAttribute('aria-pressed', 'true');
  });

  it('edit mode shows all available categories from sourceCategories prop', async () => {
    const user = userEvent.setup();
    render(<SourceList {...defaultProps} />);
    await user.click(screen.getByRole('button', { name: /edit test source/i }));

    expect(screen.getByRole('button', { name: 'All' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Technology' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Science' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Business' })).toBeInTheDocument();
  });

  it('save button in edit mode calls onUpdateSource with new values', async () => {
    const user = userEvent.setup();
    render(<SourceList {...defaultProps} />);
    await user.click(screen.getByRole('button', { name: /edit test source/i }));

    const nameInput = screen.getByDisplayValue('Test Source');
    await user.clear(nameInput);
    await user.type(nameInput, 'Updated Source');

    await user.click(screen.getByRole('button', { name: 'Save source' }));
    expect(onUpdateSource).toHaveBeenCalledWith('source-1', {
      name: 'Updated Source',
      url: 'https://example.com/rss.xml',
      categoryHint: 'Technology',
    });
  });

  it('save button in edit mode calls onUpdateSource with updated URL and category', async () => {
    const user = userEvent.setup();
    render(<SourceList {...defaultProps} />);
    await user.click(screen.getByRole('button', { name: /edit test source/i }));

    const urlInput = screen.getByDisplayValue('https://example.com/rss.xml');
    await user.clear(urlInput);
    await user.type(urlInput, 'https://example.com/new-feed.xml');

    // Change category
    await user.click(screen.getByRole('button', { name: 'Science' }));

    await user.click(screen.getByRole('button', { name: 'Save source' }));
    expect(onUpdateSource).toHaveBeenCalledWith('source-1', {
      name: 'Test Source',
      url: 'https://example.com/new-feed.xml',
      categoryHint: 'Science',
    });
  });

  it('edit mode exits after successful save', async () => {
    const user = userEvent.setup();
    render(<SourceList {...defaultProps} />);
    await user.click(screen.getByRole('button', { name: /edit test source/i }));
    expect(screen.getByRole('button', { name: 'Save source' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save source' }));
    // After save, edit form is gone
    expect(screen.queryByRole('button', { name: 'Save source' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel edit' })).not.toBeInTheDocument();
  });

  it('cancel exits edit mode without saving', async () => {
    const user = userEvent.setup();
    render(<SourceList {...defaultProps} />);
    await user.click(screen.getByRole('button', { name: /edit test source/i }));

    const nameInput = screen.getByDisplayValue('Test Source');
    await user.clear(nameInput);
    await user.type(nameInput, 'Unsaved Change');

    await user.click(screen.getByRole('button', { name: 'Cancel edit' }));
    expect(onUpdateSource).not.toHaveBeenCalled();
    // Edit form is gone
    expect(screen.queryByRole('button', { name: 'Save source' })).not.toBeInTheDocument();
    // Original name is still shown in view mode
    expect(screen.getByText('Test Source')).toBeInTheDocument();
  });

  // -----------------------------------------------------------------------
  // Delete
  // -----------------------------------------------------------------------

  it('calls onDeleteSource after confirming delete', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<SourceList {...defaultProps} />);
    await user.click(screen.getByRole('button', { name: /delete test source/i }));
    expect(onDeleteSource).toHaveBeenCalledWith('source-1');
  });

  it('does not call onDeleteSource when delete is cancelled', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<SourceList {...defaultProps} />);
    await user.click(screen.getByRole('button', { name: /delete test source/i }));
    expect(onDeleteSource).not.toHaveBeenCalled();
  });

  // -----------------------------------------------------------------------
  // Empty state
  // -----------------------------------------------------------------------

  it('renders an empty section when no sources provided', () => {
    const { container } = render(<SourceList {...defaultProps} sources={[]} />);
    const section = container.querySelector('.source-list');
    expect(section).toBeInTheDocument();
    expect(section?.children.length).toBe(0);
  });
});
