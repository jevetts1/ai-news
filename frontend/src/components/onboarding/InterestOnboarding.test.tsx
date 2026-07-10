import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { InterestOnboarding } from './InterestOnboarding';
import { defaultNewsInterests, MINIMUM_INTERESTS } from '../../data/defaultInterests';

describe('InterestOnboarding', () => {
  const defaultProps = {
    error: null,
    onSave: vi.fn(() => Promise.resolve()),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  /** Helper: find the Continue / Saving submit button */
  const findSubmitButton = () =>
    document.querySelector('button[type="submit"]') as HTMLButtonElement;

  it('renders the onboarding heading/title', () => {
    render(<InterestOnboarding {...defaultProps} />);
    expect(screen.getByText('Personalize your feed')).toBeInTheDocument();
    expect(screen.getByText('Choose the news you want scored first')).toBeInTheDocument();
  });

  it('renders a grid of interest pills from defaultNewsInterests', () => {
    render(<InterestOnboarding {...defaultProps} />);
    const grid = screen.getByLabelText('Default news interests');
    expect(grid).toBeInTheDocument();
    // Spot-check a few known interests
    expect(screen.getByText('AI')).toBeInTheDocument();
    expect(screen.getByText('Technology')).toBeInTheDocument();
    expect(screen.getByText('World')).toBeInTheDocument();
    expect(screen.getByText('Markets')).toBeInTheDocument();
    // All defaults are present
    defaultNewsInterests.forEach((interest) => {
      expect(screen.getByText(interest)).toBeInTheDocument();
    });
  });

  it('clicking an interest pill selects it', async () => {
    const user = userEvent.setup();
    render(<InterestOnboarding {...defaultProps} />);
    const pill = screen.getByText('AI').closest('button')!;
    await user.click(pill);
    expect(pill).toHaveAttribute('aria-pressed', 'true');
    expect(pill).toHaveClass('is-selected');
  });

  it('clicking an already-selected pill deselects it', async () => {
    const user = userEvent.setup();
    render(<InterestOnboarding {...defaultProps} />);
    const pill = screen.getByText('AI').closest('button')!;
    // Select
    await user.click(pill);
    expect(pill).toHaveAttribute('aria-pressed', 'true');
    // Deselect
    await user.click(pill);
    expect(pill).toHaveAttribute('aria-pressed', 'false');
    expect(pill).not.toHaveClass('is-selected');
  });

  it('shows a count of selected interests', () => {
    render(<InterestOnboarding {...defaultProps} />);
    expect(screen.getByText('0 selected')).toBeInTheDocument();
  });

  it('continue button is disabled when fewer than MINIMUM_INTERESTS selected', () => {
    render(<InterestOnboarding {...defaultProps} />);
    const continueBtn = findSubmitButton();
    expect(continueBtn).toBeDisabled();
  });

  it('continue button is enabled when 5+ interests selected', async () => {
    const user = userEvent.setup();
    render(<InterestOnboarding {...defaultProps} />);
    // Select MINIMUM_INTERESTS pills
    const pillsToSelect = defaultNewsInterests.slice(0, MINIMUM_INTERESTS);
    for (const label of pillsToSelect) {
      await user.click(screen.getByText(label));
    }
    const continueBtn = findSubmitButton();
    expect(continueBtn).toBeEnabled();
  });

  it('custom interest input: typing and pressing Enter adds a custom interest', async () => {
    const user = userEvent.setup();
    render(<InterestOnboarding {...defaultProps} />);
    const input = screen.getByPlaceholderText('Add your own theme');
    await user.type(input, 'Quantum Computing{Enter}');
    // normalizeInterest capitalizes only the first character
    expect(screen.getByText('Quantum Computing')).toBeInTheDocument();
    // Input should be cleared
    expect(input).toHaveValue('');
  });

  it('custom interest appears as a selected pill in the custom section', async () => {
    const user = userEvent.setup();
    render(<InterestOnboarding {...defaultProps} />);
    const input = screen.getByPlaceholderText('Add your own theme');
    await user.type(input, 'Robotics{Enter}');
    const customSection = screen.getByLabelText('Custom interests');
    // Should appear in the custom section and the selected count should increase
    expect(within(customSection).getByText('Robotics')).toBeInTheDocument();
    expect(screen.getByText('1 selected')).toBeInTheDocument();
  });

  it('custom interest can be removed by clicking it', async () => {
    const user = userEvent.setup();
    render(<InterestOnboarding {...defaultProps} />);
    const input = screen.getByPlaceholderText('Add your own theme');
    await user.type(input, 'Blockchain{Enter}');
    expect(screen.getByText('Blockchain')).toBeInTheDocument();
    // Click the custom interest to remove
    await user.click(screen.getByText('Blockchain'));
    expect(screen.queryByText('Blockchain')).not.toBeInTheDocument();
  });

  it('summary textarea: typing updates the textarea value', async () => {
    const user = userEvent.setup();
    render(<InterestOnboarding {...defaultProps} />);
    const textarea = screen.getByPlaceholderText(
      /Optional: describe the kinds of stories/,
    ) as HTMLTextAreaElement;
    await user.type(textarea, 'I care about AI policy and climate tech');
    expect(textarea.value).toBe('I care about AI policy and climate tech');
  });

  it('clicking "Continue" calls onSave with the selected interests and summary', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn(() => Promise.resolve());
    render(<InterestOnboarding {...defaultProps} onSave={onSave} />);
    // Select MINIMUM_INTERESTS
    const pillsToSelect = defaultNewsInterests.slice(0, MINIMUM_INTERESTS);
    for (const label of pillsToSelect) {
      await user.click(screen.getByText(label));
    }
    // Add summary
    const textarea = screen.getByPlaceholderText(
      /Optional: describe the kinds of stories/,
    );
    await user.type(textarea, 'Focus on emerging technologies');
    // Continue
    await user.click(findSubmitButton());
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith(
      pillsToSelect,
      'Focus on emerging technologies',
    );
  });

  it('does NOT call onSave when fewer than MINIMUM_INTERESTS selected', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn(() => Promise.resolve());
    render(<InterestOnboarding {...defaultProps} onSave={onSave} />);
    // Select only 1 interest
    await user.click(screen.getByText('AI'));
    await user.click(findSubmitButton());
    expect(onSave).not.toHaveBeenCalled();
  });

  it('isSaving state shows loading on the continue button', async () => {
    const user = userEvent.setup();
    // onSave returns a promise that never resolves to keep isSaving true
    const onSave = vi.fn(() => new Promise<void>(() => {}));
    render(<InterestOnboarding {...defaultProps} onSave={onSave} />);
    // Select MINIMUM_INTERESTS
    const pillsToSelect = defaultNewsInterests.slice(0, MINIMUM_INTERESTS);
    for (const label of pillsToSelect) {
      await user.click(screen.getByText(label));
    }
    await user.click(findSubmitButton());
    // Button should now show "Saving" and be disabled
    const savingBtn = findSubmitButton();
    expect(savingBtn).toHaveTextContent('Saving');
    expect(savingBtn).toBeDisabled();
  });

  it('displays error message from error prop', () => {
    render(<InterestOnboarding {...defaultProps} error="Failed to save interests" />);
    const errorEl = screen.getByText('Failed to save interests');
    expect(errorEl).toBeInTheDocument();
    expect(errorEl).toHaveClass('auth-error');
  });

  it('renders "remaining count" message when fewer than MINIMUM_INTERESTS selected', () => {
    render(<InterestOnboarding {...defaultProps} />);
    expect(screen.getByText(`${MINIMUM_INTERESTS} more required`)).toBeInTheDocument();
  });

  it('renders "Ready to build" message when enough interests selected', async () => {
    const user = userEvent.setup();
    render(<InterestOnboarding {...defaultProps} />);
    const pillsToSelect = defaultNewsInterests.slice(0, MINIMUM_INTERESTS);
    for (const label of pillsToSelect) {
      await user.click(screen.getByText(label));
    }
    expect(screen.getByText('Ready to build your workspace')).toBeInTheDocument();
  });

  it('duplicate custom interest is not added', async () => {
    const user = userEvent.setup();
    render(<InterestOnboarding {...defaultProps} />);
    const input = screen.getByPlaceholderText('Add your own theme');
    await user.type(input, 'Quantum Computing{Enter}');
    await user.type(input, 'Quantum Computing{Enter}');
    // Only the "Add" button + the one custom interest pill should be in the section
    const customSection = screen.getByLabelText('Custom interests');
    // There are two buttons: "Add" ghost button and the custom interest pill
    const allButtons = customSection.querySelectorAll('button');
    // The "Add" button (ghost-button) and one custom-interest button
    expect(allButtons).toHaveLength(2);
    // Verify the custom interest pill text is "Quantum Computing"
    expect(within(customSection).getByText('Quantum Computing')).toBeInTheDocument();
  });
});
