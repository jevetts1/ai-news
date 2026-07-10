import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AddSourceForm } from './AddSourceForm';

// ---------------------------------------------------------------------------
// Suite
// ---------------------------------------------------------------------------

describe('AddSourceForm', () => {
  const onAddSource = vi.fn(() => Promise.resolve());

  const defaultProps = {
    sourceCategories: ['Technology', 'Science', 'Business'],
    onAddSource,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  // -----------------------------------------------------------------------
  // Rendering
  // -----------------------------------------------------------------------

  it('renders name input field', () => {
    render(<AddSourceForm {...defaultProps} />);
    expect(screen.getByPlaceholderText('e.g. Politics')).toBeInTheDocument();
  });

  it('renders URL input field', () => {
    render(<AddSourceForm {...defaultProps} />);
    expect(screen.getByPlaceholderText('https://example.com/rss.xml')).toBeInTheDocument();
  });

  it('renders category dropdown with options from sourceCategories prop', () => {
    render(<AddSourceForm {...defaultProps} />);
    const categorySelect = screen.getByRole('combobox', { name: 'Source category' });
    expect(categorySelect).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'All' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Technology' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Science' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Business' })).toBeInTheDocument();
  });

  it('renders submit button with "Add feed" text', () => {
    render(<AddSourceForm {...defaultProps} />);
    expect(screen.getByRole('button', { name: /add feed/i })).toBeInTheDocument();
  });

  // -----------------------------------------------------------------------
  // Submission
  // -----------------------------------------------------------------------

  it('calls onAddSource with { name, url, categoryHint } on submit', async () => {
    const user = userEvent.setup();
    render(<AddSourceForm {...defaultProps} />);

    await user.type(screen.getByPlaceholderText('e.g. Politics'), 'AI News');
    await user.type(
      screen.getByPlaceholderText('https://example.com/rss.xml'),
      'https://example.com/ai-news/rss.xml',
    );
    await user.selectOptions(screen.getByRole('combobox', { name: 'Source category' }), 'Technology');

    await user.click(screen.getByRole('button', { name: /add feed/i }));
    expect(onAddSource).toHaveBeenCalledWith({
      name: 'AI News',
      url: 'https://example.com/ai-news/rss.xml',
      categoryHint: 'Technology',
    });
  });

  it('calls onAddSource with empty categoryHint when "All" is selected', async () => {
    const user = userEvent.setup();
    render(<AddSourceForm {...defaultProps} />);

    await user.type(screen.getByPlaceholderText('e.g. Politics'), 'My Feed');
    await user.type(screen.getByPlaceholderText('https://example.com/rss.xml'), 'https://example.com/rss');
    // Default "All" is selected — submit

    await user.click(screen.getByRole('button', { name: /add feed/i }));
    expect(onAddSource).toHaveBeenCalledWith({
      name: 'My Feed',
      url: 'https://example.com/rss',
      categoryHint: '',
    });
  });

  // -----------------------------------------------------------------------
  // Validation — missing name or URL prevents submission
  // -----------------------------------------------------------------------

  it('does not call onAddSource when name is empty', async () => {
    const user = userEvent.setup();
    render(<AddSourceForm {...defaultProps} />);

    await user.type(screen.getByPlaceholderText('https://example.com/rss.xml'), 'https://example.com/rss');
    await user.click(screen.getByRole('button', { name: /add feed/i }));
    expect(onAddSource).not.toHaveBeenCalled();
  });

  it('does not call onAddSource when URL is empty', async () => {
    const user = userEvent.setup();
    render(<AddSourceForm {...defaultProps} />);

    await user.type(screen.getByPlaceholderText('e.g. Politics'), 'My Feed');
    await user.click(screen.getByRole('button', { name: /add feed/i }));
    expect(onAddSource).not.toHaveBeenCalled();
  });

  it('does not call onAddSource when name is only whitespace', async () => {
    const user = userEvent.setup();
    render(<AddSourceForm {...defaultProps} />);

    await user.type(screen.getByPlaceholderText('e.g. Politics'), '   ');
    await user.type(screen.getByPlaceholderText('https://example.com/rss.xml'), 'https://example.com/rss');
    await user.click(screen.getByRole('button', { name: /add feed/i }));
    expect(onAddSource).not.toHaveBeenCalled();
  });

  it('does not call onAddSource when URL is only whitespace', async () => {
    const user = userEvent.setup();
    render(<AddSourceForm {...defaultProps} />);

    await user.type(screen.getByPlaceholderText('e.g. Politics'), 'My Feed');
    await user.type(screen.getByPlaceholderText('https://example.com/rss.xml'), '   ');
    await user.click(screen.getByRole('button', { name: /add feed/i }));
    expect(onAddSource).not.toHaveBeenCalled();
  });

  // -----------------------------------------------------------------------
  // Loading state
  // -----------------------------------------------------------------------

  it('shows loading state (button text "Adding" and disabled) while saving', async () => {
    // Keep the promise pending to observe the saving state
    const pendingPromise = new Promise< void>(() => {});
    const onAddSourcePending = vi.fn(() => pendingPromise);
    const user = userEvent.setup();

    render(
      <AddSourceForm
        sourceCategories={defaultProps.sourceCategories}
        onAddSource={onAddSourcePending}
      />,
    );

    await user.type(screen.getByPlaceholderText('e.g. Politics'), 'AI News');
    await user.type(
      screen.getByPlaceholderText('https://example.com/rss.xml'),
      'https://example.com/rss',
    );

    const submitButton = screen.getByRole('button', { name: /add feed/i });
    await user.click(submitButton);

    // After clicking, the button should show "Adding" and be disabled
    expect(screen.getByRole('button', { name: /adding/i })).toBeDisabled();
  });

  // -----------------------------------------------------------------------
  // Form reset after submission
  // -----------------------------------------------------------------------

  it('resets form fields after successful submission', async () => {
    const user = userEvent.setup();
    render(<AddSourceForm {...defaultProps} />);

    const nameInput = screen.getByPlaceholderText('e.g. Politics');
    const urlInput = screen.getByPlaceholderText('https://example.com/rss.xml');

    await user.type(nameInput, 'AI News');
    await user.type(urlInput, 'https://example.com/rss');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Source category' }), 'Science');
    await user.click(screen.getByRole('button', { name: /add feed/i }));

    // After submission, fields should be reset to empty
    expect(nameInput).toHaveValue('');
    expect(urlInput).toHaveValue('');
    expect(screen.getByRole('combobox', { name: 'Source category' })).toHaveValue('');
  });
});
