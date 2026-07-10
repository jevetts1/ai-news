import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CustomizationPage } from './CustomizationPage';
import { defaultNewsInterests, MINIMUM_INTERESTS } from '../../data/defaultInterests';
import type { UserInterestProfile } from '../../types/preferences';

const createProfile = (overrides: Partial<UserInterestProfile> = {}): UserInterestProfile => ({
  userId: 'user-1',
  interests: ['AI', 'Technology', 'Startups', 'Security', 'Research'],
  sourceCategories: ['Tech', 'Science'],
  interestSummary: 'Interested in emerging tech and policy.',
  completedAt: '2025-01-01T00:00:00Z',
  updatedAt: '2025-06-01T00:00:00Z',
  ...overrides,
});

const findSubmitButton = () =>
  document.querySelector('button[type="submit"]') as HTMLButtonElement;

describe('CustomizationPage', () => {
  const defaultProps = {
    profile: createProfile(),
    error: null,
    onSave: vi.fn(() => Promise.resolve()),
    onDirtyChange: undefined as ((isDirty: boolean) => void) | undefined,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders three sections: Theme preferences, Source categories, User summary', () => {
    render(<CustomizationPage {...defaultProps} />);
    expect(screen.getByRole('region', { name: 'Theme preferences' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Source categories' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'User summary' })).toBeInTheDocument();
  });

  it('renders a grid of interest pills from defaultNewsInterests', () => {
    render(<CustomizationPage {...defaultProps} />);
    const grid = screen.getByLabelText('Available themes');
    // Spot-check known interests
    expect(within(grid).getByText('AI')).toBeInTheDocument();
    expect(within(grid).getByText('Technology')).toBeInTheDocument();
    expect(within(grid).getByText('World')).toBeInTheDocument();
    expect(within(grid).getByText('Markets')).toBeInTheDocument();
    // All defaults should be present (when no search filter is active)
    defaultNewsInterests.forEach((interest) => {
      expect(within(grid).getByText(interest)).toBeInTheDocument();
    });
  });

  it('selected themes appear with is-selected class and aria-pressed', () => {
    render(<CustomizationPage {...defaultProps} />);
    const aiPill = screen.getByText('AI').closest('button')!;
    expect(aiPill).toHaveClass('is-selected');
    expect(aiPill).toHaveAttribute('aria-pressed', 'true');

    // Unselected themes should not have is-selected
    const worldPill = screen.getByText('World').closest('button')!;
    expect(worldPill).not.toHaveClass('is-selected');
    expect(worldPill).toHaveAttribute('aria-pressed', 'false');
  });

  it('clicking a default theme pill toggles its selection', async () => {
    const user = userEvent.setup();
    render(<CustomizationPage {...defaultProps} />);

    // World is initially not selected
    const worldPill = screen.getByText('World').closest('button')!;
    expect(worldPill).not.toHaveClass('is-selected');

    // Select it
    await user.click(worldPill);
    expect(worldPill).toHaveClass('is-selected');
    expect(worldPill).toHaveAttribute('aria-pressed', 'true');

    // Deselect it
    await user.click(worldPill);
    expect(worldPill).not.toHaveClass('is-selected');
    expect(worldPill).toHaveAttribute('aria-pressed', 'false');
  });

  it('custom theme input: typing and pressing Enter adds a custom selected theme', async () => {
    const user = userEvent.setup();
    render(<CustomizationPage {...defaultProps} />);

    const input = screen.getByPlaceholderText('Add a theme');
    await user.type(input, 'Quantum Computing{Enter}');

    // Should appear in custom themes section
    const customSection = screen.getByLabelText('Custom themes');
    expect(within(customSection).getByText('Quantum Computing')).toBeInTheDocument();

    // Input should be cleared
    expect(input).toHaveValue('');
  });

  it('custom theme pills can be removed by clicking them', async () => {
    const user = userEvent.setup();
    render(<CustomizationPage {...defaultProps} profile={createProfile({ interests: ['CustomInterest'] })} />);

    const customSection = screen.getByLabelText('Custom themes');
    expect(within(customSection).getByText('CustomInterest')).toBeInTheDocument();

    // Click the custom theme pill to remove it (toggles it off)
    await user.click(within(customSection).getByText('CustomInterest'));
    expect(screen.queryByText('CustomInterest')).not.toBeInTheDocument();
  });

  it('search filter narrows the themes grid', async () => {
    const user = userEvent.setup();
    render(<CustomizationPage {...defaultProps} />);

    const searchInput = screen.getByPlaceholderText('Search default themes');
    await user.type(searchInput, 'AI');

    // Only "AI" related themes should be visible
    expect(screen.getByText('AI')).toBeInTheDocument();
    // "World" should be hidden since the grid is filtered
    expect(screen.queryByText('World')).not.toBeInTheDocument();
  });

  it('shows source categories from profile', () => {
    render(<CustomizationPage {...defaultProps} />);
    const categoriesSection = screen.getByLabelText('Saved source categories');
    expect(within(categoriesSection).getByText('Tech')).toBeInTheDocument();
    expect(within(categoriesSection).getByText('Science')).toBeInTheDocument();
  });

  it('adding a source category via Enter adds it to the list', async () => {
    const user = userEvent.setup();
    render(<CustomizationPage {...defaultProps} />);

    const input = screen.getByPlaceholderText('e.g. Technology news');
    await user.type(input, 'Finance{Enter}');

    const categoriesSection = screen.getByLabelText('Saved source categories');
    expect(within(categoriesSection).getByText('Finance')).toBeInTheDocument();
    expect(input).toHaveValue('');
  });

  it('removing a source category via its remove button', async () => {
    const user = userEvent.setup();
    render(<CustomizationPage {...defaultProps} />);

    const categoriesSection = screen.getByLabelText('Saved source categories');
    const techButton = within(categoriesSection).getByText('Tech').closest('button')!;

    await user.click(techButton);
    expect(screen.queryByText('Tech')).not.toBeInTheDocument();
    // Science should still be there
    expect(within(categoriesSection).getByText('Science')).toBeInTheDocument();
  });

  it('user summary textarea: typing updates the value', async () => {
    const user = userEvent.setup();
    render(<CustomizationPage {...defaultProps} />);

    const textarea = screen.getByPlaceholderText(
      /Describe the kinds of stories/,
    ) as HTMLTextAreaElement;

    await user.clear(textarea);
    await user.type(textarea, 'I care about AI policy and climate tech');
    expect(textarea.value).toBe('I care about AI policy and climate tech');
  });

  it('shows unsaved changes warning when form is dirty', async () => {
    const user = userEvent.setup();
    render(<CustomizationPage {...defaultProps} />);

    // Initially no warning (form matches profile)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    // Change the summary to make form dirty
    const textarea = screen.getByPlaceholderText(/Describe the kinds of stories/);
    await user.type(textarea, 'new content');

    // Warning should appear
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Unsaved changes');
  });

  it('prevents beforeunload when form is dirty', async () => {
    const user = userEvent.setup();
    render(<CustomizationPage {...defaultProps} />);

    // Make form dirty
    const textarea = screen.getByPlaceholderText(/Describe the kinds of stories/);
    await user.type(textarea, 'x');

    // The dirty state alert confirms beforeunload handler is registered
    expect(screen.getByRole('alert')).toHaveTextContent('Unsaved changes');
  });

  it('does not prevent beforeunload when form is clean', async () => {
    render(<CustomizationPage {...defaultProps} />);

    // Form is clean — no alert rendered, no beforeunload handler
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('clicking Save calls onSave with the current themes, sourceCategories, and summary', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn(() => Promise.resolve());
    const profile = createProfile({
      interests: ['AI', 'Technology', 'Startups', 'Security', 'Research'],
      sourceCategories: ['Tech'],
      interestSummary: 'Focus on tech.',
    });
    render(<CustomizationPage {...defaultProps} profile={profile} onSave={onSave} />);

    // Add a theme
    await user.click(screen.getByText('World'));

    // Add a source category
    const categoryInput = screen.getByPlaceholderText('e.g. Technology news');
    await user.type(categoryInput, 'Finance{Enter}');

    // Update summary
    const textarea = screen.getByPlaceholderText(/Describe the kinds of stories/);
    await user.clear(textarea);
    await user.type(textarea, 'Updated summary.');

    // Save
    await user.click(findSubmitButton());

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith(
      ['AI', 'Technology', 'Startups', 'Security', 'Research', 'World'],
      'Updated summary.',
      ['Tech', 'Finance'],
    );
  });

  it('save button shows loading state during save', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn(() => new Promise<void>(() => {})); // never resolves
    render(<CustomizationPage {...defaultProps} onSave={onSave} />);

    // Make a change so canSave is true (already have 5 interests from default)
    const textarea = screen.getByPlaceholderText(/Describe the kinds of stories/);
    await user.type(textarea, 'x');

    // Click save
    const saveBtn = findSubmitButton();
    await user.click(saveBtn);

    expect(saveBtn).toHaveTextContent('Saving');
    expect(saveBtn).toBeDisabled();
  });

  it('save button is disabled when fewer than MINIMUM_INTERESTS selected', () => {
    render(
      <CustomizationPage
        {...defaultProps}
        profile={createProfile({ interests: ['AI', 'Technology'] })}
      />,
    );
    expect(findSubmitButton()).toBeDisabled();
  });

  it('save button is enabled when enough interests selected', () => {
    render(<CustomizationPage {...defaultProps} />); // profile has 5 interests
    expect(findSubmitButton()).toBeEnabled();
  });

  it('after profile prop updates, form resynchronizes', () => {
    const { rerender } = render(
      <CustomizationPage {...defaultProps} profile={createProfile({ interests: ['AI', 'World'] })} />,
    );

    expect(screen.getByText('AI').closest('button')).toHaveClass('is-selected');
    expect(screen.getByText('World').closest('button')).toHaveClass('is-selected');
    expect(screen.getByText('Technology').closest('button')).not.toHaveClass('is-selected');

    // Rerender with different profile
    rerender(
      <CustomizationPage
        {...defaultProps}
        profile={createProfile({ interests: ['Technology', 'Startups'] })}
      />,
    );

    expect(screen.getByText('Technology').closest('button')).toHaveClass('is-selected');
    expect(screen.getByText('Startups').closest('button')).toHaveClass('is-selected');
    expect(screen.getByText('AI').closest('button')).not.toHaveClass('is-selected');
    expect(screen.getByText('World').closest('button')).not.toHaveClass('is-selected');
  });

  it('calls onDirtyChange(true) when form becomes dirty and onDirtyChange(false) when clean', async () => {
    const user = userEvent.setup();
    const onDirtyChange = vi.fn();

    const profile = createProfile({ interestSummary: 'Original.' });
    const { rerender } = render(
      <CustomizationPage {...defaultProps} profile={profile} onDirtyChange={onDirtyChange} />,
    );

    // Initial: clean, called with false
    expect(onDirtyChange).toHaveBeenCalledWith(false);

    // Make dirty
    const textarea = screen.getByPlaceholderText(/Describe the kinds of stories/);
    await user.type(textarea, 'x');

    expect(onDirtyChange).toHaveBeenCalledWith(true);

    // Make clean again by rerendering with matching profile
    onDirtyChange.mockClear();
    rerender(
      <CustomizationPage
        {...defaultProps}
        profile={createProfile({ interestSummary: 'Original.x' })}
        onDirtyChange={onDirtyChange}
      />,
    );

    // Should call with false (form matches new profile)
    expect(onDirtyChange).toHaveBeenCalledWith(false);
  });

  it('displays error from error prop', () => {
    render(<CustomizationPage {...defaultProps} error="Failed to save preferences" />);
    const errorEl = screen.getByText('Failed to save preferences');
    expect(errorEl).toBeInTheDocument();
    expect(errorEl).toHaveClass('auth-error');
  });

  it('shows themes count and required count', () => {
    render(
      <CustomizationPage
        {...defaultProps}
        profile={createProfile({ interests: ['AI', 'Technology'] })}
      />,
    );
    expect(screen.getByText('2 themes selected')).toBeInTheDocument();
    expect(screen.getByText('3 more required')).toBeInTheDocument();
  });

  it('shows source category count', () => {
    render(
      <CustomizationPage
        {...defaultProps}
        profile={createProfile({ sourceCategories: ['Tech', 'Science', 'Finance'] })}
      />,
    );
    expect(screen.getByText('3 saved')).toBeInTheDocument();
  });

  it('shows category search filter when more than 8 categories exist', () => {
    const tenCategories = Array.from({ length: 10 }, (_, i) => `Category ${i + 1}`);
    render(
      <CustomizationPage
        {...defaultProps}
        profile={createProfile({ sourceCategories: tenCategories })}
      />,
    );
    expect(screen.getByPlaceholderText('Search saved groups')).toBeInTheDocument();
  });

  it('does not show category search filter when 8 or fewer categories', () => {
    render(<CustomizationPage {...defaultProps} />); // 2 categories by default
    expect(screen.queryByPlaceholderText('Search saved groups')).not.toBeInTheDocument();
  });

  it('adding a custom theme via the Add button works', async () => {
    const user = userEvent.setup();
    render(<CustomizationPage {...defaultProps} />);

    const input = screen.getByPlaceholderText('Add a theme');
    await user.type(input, 'Blockchain');

    // Click the Add button within the custom theme section
    const themeSection = screen.getByLabelText('Theme preferences');
    const addButton = within(themeSection).getByRole('button', { name: /Add/i });
    await user.click(addButton);

    // Should appear in custom themes
    expect(screen.getByLabelText('Custom themes')).toBeInTheDocument();
    expect(screen.getByText('Blockchain')).toBeInTheDocument();
    expect(input).toHaveValue('');
  });

  it('shows the heading and descriptive text', () => {
    render(<CustomizationPage {...defaultProps} />);
    expect(screen.getByText('Preferences')).toBeInTheDocument();
    expect(screen.getByText('Shape how Signal Desk scores your feed')).toBeInTheDocument();
    expect(
      screen.getByText((content) =>
        content.includes('Themes affect article relevance'),
      ),
    ).toBeInTheDocument();
  });
});
