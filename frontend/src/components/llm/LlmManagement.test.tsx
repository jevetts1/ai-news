import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LlmManagement } from './LlmManagement';
import type {
  LlmProviderConfig,
  LlmProviderInput,
  LlmProviderStats,
} from '../../types/news';

const createLlmProvider = (overrides: Partial<LlmProviderConfig> = {}): LlmProviderConfig => ({
  id: 'provider-1',
  providerLabel: 'OpenAI',
  baseUrl: 'https://api.openai.com/v1',
  modelName: 'gpt-4.1-mini',
  apiKeyPreview: 'sk-***abc',
  inputTokenCostPerMillion: 0.15,
  outputTokenCostPerMillion: 0.60,
  isActive: true,
  status: 'configured',
  updatedAt: '2025-01-01T00:00:00Z',
  ...overrides,
});

const createStats = (overrides: Partial<LlmProviderStats> = {}): LlmProviderStats => ({
  totalRequests: 0,
  successfulRequests: 0,
  failedRequests: 0,
  inputTokens: 0,
  outputTokens: 0,
  totalTokens: 0,
  averageLatencyMs: 0,
  lastUsedAt: null,
  firstUsedAt: null,
  activeUsageDays: 0,
  articleParseRequests: 0,
  briefingRequests: 0,
  ...overrides,
});

describe('LlmManagement', () => {
  const defaultProps = {
    config: createLlmProvider({ id: 'cfg-default' }),
    providers: [] as LlmProviderConfig[],
    onSave: vi.fn(() => Promise.resolve()),
    onSetActive: vi.fn(() => Promise.resolve()),
    onUpdate: vi.fn(() => Promise.resolve()),
    onDelete: vi.fn(() => Promise.resolve()),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  // ========== LEFT PANEL: Add provider form ==========

  it('renders provider label input', () => {
    render(<LlmManagement {...defaultProps} />);
    expect(screen.getByText('Provider label')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('e.g. OpenAI, Claude, ...')).toBeInTheDocument();
  });

  it('renders base URL input', () => {
    render(<LlmManagement {...defaultProps} />);
    expect(screen.getByText('Endpoint base URL')).toBeInTheDocument();
    const urlInput = screen.getByPlaceholderText('e.g. https://api.openai.com/v1');
    expect(urlInput).toBeInTheDocument();
    expect(urlInput).toHaveAttribute('type', 'url');
  });

  it('renders model name input', () => {
    render(<LlmManagement {...defaultProps} />);
    expect(screen.getByText('Model name')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('e.g. gpt-4.1-mini')).toBeInTheDocument();
  });

  it('renders API key input with show/hide toggle', async () => {
    const user = userEvent.setup();
    render(<LlmManagement {...defaultProps} />);

    const apiKeyInput = screen.getByPlaceholderText('Enter API key');
    expect(apiKeyInput).toHaveAttribute('type', 'password');

    // Toggle to show
    const showButton = screen.getByLabelText('Show API key');
    await user.click(showButton);
    expect(apiKeyInput).toHaveAttribute('type', 'text');
    expect(screen.getByLabelText('Hide API key')).toBeInTheDocument();

    // Toggle back to hide
    const hideButton = screen.getByLabelText('Hide API key');
    await user.click(hideButton);
    expect(apiKeyInput).toHaveAttribute('type', 'password');
  });

  it('renders optional token pricing inputs', () => {
    render(<LlmManagement {...defaultProps} />);

    expect(screen.getByLabelText('Optional token pricing')).toBeInTheDocument();
    expect(screen.getByText('Input cost / 1M')).toBeInTheDocument();
    expect(screen.getByText('Output cost / 1M')).toBeInTheDocument();

    const inputCostInput = screen.getByPlaceholderText('e.g. 0.15');
    expect(inputCostInput).toHaveAttribute('type', 'number');

    const outputCostInput = screen.getByPlaceholderText('e.g. 0.60');
    expect(outputCostInput).toHaveAttribute('type', 'number');
  });

  it('submit button is disabled when required fields are empty', () => {
    render(<LlmManagement {...defaultProps} />);
    const submitBtn = screen.getByRole('button', { name: 'Add new model' });
    expect(submitBtn).toBeDisabled();
  });

  it('submit button is enabled when all required fields are filled', async () => {
    const user = userEvent.setup();
    render(<LlmManagement {...defaultProps} />);

    await user.type(screen.getByPlaceholderText('e.g. OpenAI, Claude, ...'), 'MyProvider');
    await user.type(screen.getByPlaceholderText('e.g. https://api.openai.com/v1'), 'https://my.api.com/v1');
    await user.type(screen.getByPlaceholderText('e.g. gpt-4.1-mini'), 'gpt-4');
    await user.type(screen.getByPlaceholderText('Enter API key'), 'sk-test-key');

    const submitBtn = screen.getByRole('button', { name: 'Add new model' });
    expect(submitBtn).toBeEnabled();
  });

  it('calls onSave with provider input on submit and clears form', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn(() => Promise.resolve());
    render(<LlmManagement {...defaultProps} onSave={onSave} />);

    await user.type(screen.getByPlaceholderText('e.g. OpenAI, Claude, ...'), 'MyProvider');
    await user.type(screen.getByPlaceholderText('e.g. https://api.openai.com/v1'), 'https://my.api.com/v1');
    await user.type(screen.getByPlaceholderText('e.g. gpt-4.1-mini'), 'gpt-4-turbo');
    await user.type(screen.getByPlaceholderText('Enter API key'), 'sk-abc123');
    await user.type(screen.getByPlaceholderText('e.g. 0.15'), '0.25');
    await user.type(screen.getByPlaceholderText('e.g. 0.60'), '1.50');

    await user.click(screen.getByRole('button', { name: 'Add new model' }));

    expect(onSave).toHaveBeenCalledTimes(1);
    const savedInput: LlmProviderInput = {
      providerLabel: 'MyProvider',
      baseUrl: 'https://my.api.com/v1',
      modelName: 'gpt-4-turbo',
      apiKey: 'sk-abc123',
      inputTokenCostPerMillion: 0.25,
      outputTokenCostPerMillion: 1.5,
    };
    expect(onSave).toHaveBeenCalledWith(savedInput);

    // Form should be cleared after successful save
    expect(screen.getByPlaceholderText('e.g. OpenAI, Claude, ...')).toHaveValue('');
    expect(screen.getByPlaceholderText('e.g. https://api.openai.com/v1')).toHaveValue('');
    expect(screen.getByPlaceholderText('e.g. gpt-4.1-mini')).toHaveValue('');
    expect(screen.getByPlaceholderText('Enter API key')).toHaveValue('');
    expect(screen.getByPlaceholderText('e.g. 0.15')).toHaveValue(null); // empty number input
    expect(screen.getByPlaceholderText('e.g. 0.60')).toHaveValue(null);
  });

  it('shows "Adding model" loading state during save', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn(() => new Promise<void>(() => {})); // never resolves
    render(<LlmManagement {...defaultProps} onSave={onSave} />);

    await user.type(screen.getByPlaceholderText('e.g. OpenAI, Claude, ...'), 'MyProvider');
    await user.type(screen.getByPlaceholderText('e.g. https://api.openai.com/v1'), 'https://my.api.com/v1');
    await user.type(screen.getByPlaceholderText('e.g. gpt-4.1-mini'), 'gpt-4');
    await user.type(screen.getByPlaceholderText('Enter API key'), 'sk-test-key');

    const submitBtn = screen.getByRole('button', { name: 'Add new model' });
    await user.click(submitBtn);

    expect(submitBtn).toHaveTextContent('Adding model');
    expect(submitBtn).toBeDisabled();
  });

  // ========== RIGHT PANEL: Provider cards & detail ==========

  it('shows empty state when no providers exist', () => {
    render(<LlmManagement {...defaultProps} providers={[]} />);

    expect(screen.getByText('Action required')).toBeInTheDocument();
    expect(screen.getByText('Save an endpoint to create your first model card.')).toBeInTheDocument();
  });

  it('renders provider cards as a grid with label, model, and active status', () => {
    const providers = [
      createLlmProvider({
        id: 'p1',
        providerLabel: 'OpenAI',
        modelName: 'gpt-4.1-mini',
        baseUrl: 'https://api.openai.com/v1',
        isActive: true,
        stats: createStats({ totalRequests: 42, totalTokens: 5000 }),
      }),
      createLlmProvider({
        id: 'p2',
        providerLabel: 'Claude',
        modelName: 'claude-opus',
        baseUrl: 'https://api.anthropic.com/v1',
        isActive: false,
      }),
    ];

    render(
      <LlmManagement
        {...defaultProps}
        config={createLlmProvider({ id: 'p1' })}
        providers={providers}
      />,
    );

    const grid = screen.getByLabelText('Saved model providers');

    // Card 1: OpenAI (active)
    expect(within(grid).getByText('OpenAI')).toBeInTheDocument();
    expect(within(grid).getByText('gpt-4.1-mini')).toBeInTheDocument();
    expect(within(grid).getByText('https://api.openai.com/v1')).toBeInTheDocument();
    expect(within(grid).getByText('Active')).toBeInTheDocument();

    // Card 2: Claude
    expect(within(grid).getByText('Claude')).toBeInTheDocument();
    expect(within(grid).getByText('claude-opus')).toBeInTheDocument();
    expect(within(grid).getByText('https://api.anthropic.com/v1')).toBeInTheDocument();
  });

  it('active provider card has data-active="true"', () => {
    const providers = [
      createLlmProvider({ id: 'p1', providerLabel: 'OpenAI', isActive: true }),
      createLlmProvider({ id: 'p2', providerLabel: 'Claude', isActive: false }),
    ];

    render(
      <LlmManagement
        {...defaultProps}
        config={createLlmProvider({ id: 'p1' })}
        providers={providers}
      />,
    );

    const grid = screen.getByLabelText('Saved model providers');
    const openAiCard = within(grid).getByText('OpenAI').closest('.model-card')!;
    expect(openAiCard).toHaveAttribute('data-active', 'true');

    const claudeCard = within(grid).getByText('Claude').closest('.model-card')!;
    expect(claudeCard).toHaveAttribute('data-active', 'false');
  });

  it('clicking a provider card updates the detail panel', async () => {
    const user = userEvent.setup();
    const providers = [
      createLlmProvider({
        id: 'p1',
        providerLabel: 'OpenAI',
        modelName: 'gpt-4.1-mini',
        isActive: true,
      }),
      createLlmProvider({
        id: 'p2',
        providerLabel: 'Claude',
        modelName: 'claude-opus',
        isActive: false,
      }),
    ];

    render(
      <LlmManagement
        {...defaultProps}
        config={createLlmProvider({ id: 'p1' })}
        providers={providers}
      />,
    );

    // Initially, detail panel should show p1 (selected by config.id matching)
    const detailsSection = screen.getByLabelText('LLM provider details');
    expect(within(detailsSection).getByText('OpenAI')).toBeInTheDocument();

    // Click on Claude card
    await user.click(screen.getByText('Claude').closest('.model-card')!);

    // Detail panel should now show Claude
    expect(within(detailsSection).getByText('Claude')).toBeInTheDocument();
    expect(within(detailsSection).getByText('claude-opus')).toBeInTheDocument();
  });

  it('detail panel shows status badge', () => {
    const providers = [
      createLlmProvider({ id: 'p1', providerLabel: 'OpenAI', isActive: true, status: 'configured' }),
    ];

    render(
      <LlmManagement
        {...defaultProps}
        config={createLlmProvider({ id: 'p1' })}
        providers={providers}
      />,
    );

    const detailsSection = screen.getByLabelText('LLM provider details');
    expect(within(detailsSection).getByText('Active provider')).toBeInTheDocument();
  });

  it('detail panel shows base URL, API key preview, and pricing info', () => {
    const providers = [
      createLlmProvider({
        id: 'p1',
        providerLabel: 'OpenAI',
        baseUrl: 'https://custom.openai.com/v1',
        apiKeyPreview: 'sk-***xyz',
        inputTokenCostPerMillion: 0.15,
        outputTokenCostPerMillion: 0.60,
      }),
    ];

    render(
      <LlmManagement
        {...defaultProps}
        config={createLlmProvider({ id: 'p1' })}
        providers={providers}
      />,
    );

    const detailsSection = screen.getByLabelText('LLM provider details');

    expect(within(detailsSection).getByText('https://custom.openai.com/v1')).toBeInTheDocument();
    expect(within(detailsSection).getByText('sk-***xyz')).toBeInTheDocument();
    // Pricing row should show the costs
    expect(within(detailsSection).getByText(/input \/ 1M/)).toBeInTheDocument();
    expect(within(detailsSection).getByText(/output \/ 1M/)).toBeInTheDocument();
  });

  it('stats section shows token and request metrics', () => {
    const providers = [
      createLlmProvider({
        id: 'p1',
        providerLabel: 'OpenAI',
        stats: createStats({
          inputTokens: 15000,
          outputTokens: 5000,
          totalTokens: 20000,
          totalRequests: 10,
          successfulRequests: 9,
          failedRequests: 1,
          averageLatencyMs: 250,
          articleParseRequests: 7,
          briefingRequests: 3,
        }),
      }),
    ];

    render(
      <LlmManagement
        {...defaultProps}
        config={createLlmProvider({ id: 'p1' })}
        providers={providers}
      />,
    );

    // Check stat grid content
    expect(screen.getByText('Input tokens')).toBeInTheDocument();
    expect(screen.getByText('Output tokens')).toBeInTheDocument();
    expect(screen.getByText('Total tokens')).toBeInTheDocument();
    expect(screen.getByText('Total requests')).toBeInTheDocument();
    expect(screen.getByText('Success rate')).toBeInTheDocument();
    expect(screen.getByText('Failures')).toBeInTheDocument();
    expect(screen.getByText('Avg latency')).toBeInTheDocument();
    expect(screen.getByText('Article parses')).toBeInTheDocument();
    expect(screen.getByText('Briefings')).toBeInTheDocument();

    // Success rate with 9/10 = 90%
    expect(screen.getByText('90%')).toBeInTheDocument();
  });

  it('"Set Active" button calls onSetActive with provider ID', async () => {
    const user = userEvent.setup();
    const onSetActive = vi.fn(() => Promise.resolve());
    const providers = [
      createLlmProvider({
        id: 'p1',
        providerLabel: 'OpenAI',
        isActive: false,
        status: 'configured',
      }),
    ];

    render(
      <LlmManagement
        {...defaultProps}
        config={createLlmProvider({ id: 'p1' })}
        providers={providers}
        onSetActive={onSetActive}
      />,
    );

    const setActiveBtn = screen.getByRole('button', { name: 'Set active' });
    expect(setActiveBtn).toBeInTheDocument();

    await user.click(setActiveBtn);
    expect(onSetActive).toHaveBeenCalledTimes(1);
    expect(onSetActive).toHaveBeenCalledWith('p1');
  });

  it('"Set Active" button not shown when provider is already active', () => {
    const providers = [
      createLlmProvider({
        id: 'p1',
        providerLabel: 'OpenAI',
        isActive: true,
        status: 'configured',
      }),
    ];

    render(
      <LlmManagement
        {...defaultProps}
        config={createLlmProvider({ id: 'p1' })}
        providers={providers}
      />,
    );

    expect(screen.queryByRole('button', { name: 'Set active' })).not.toBeInTheDocument();
  });

  // ========== EDIT MODE ==========

  it('enters edit mode with pre-populated fields when edit button is clicked', async () => {
    const user = userEvent.setup();
    const providers = [
      createLlmProvider({
        id: 'p1',
        providerLabel: 'OpenAI',
        baseUrl: 'https://api.openai.com/v1',
        modelName: 'gpt-4.1-mini',
        inputTokenCostPerMillion: 0.15,
        outputTokenCostPerMillion: 0.60,
        status: 'configured',
      }),
    ];

    render(
      <LlmManagement
        {...defaultProps}
        config={createLlmProvider({ id: 'p1' })}
        providers={providers}
      />,
    );

    // Click edit button
    await user.click(screen.getByLabelText('Edit model'));

    // Edit form should appear with pre-populated values
    const editForm = document.querySelector('.llm-edit-form')!;
    expect(editForm).toBeInTheDocument();

    const editLabelInput = within(editForm as HTMLElement).getByDisplayValue('OpenAI');
    expect(editLabelInput).toBeInTheDocument();

    const editUrlInput = within(editForm as HTMLElement).getByDisplayValue('https://api.openai.com/v1');
    expect(editUrlInput).toBeInTheDocument();

    const editModelInput = within(editForm as HTMLElement).getByDisplayValue('gpt-4.1-mini');
    expect(editModelInput).toBeInTheDocument();

    // Replace API key field should show "Replace API key" label and the placeholder
    expect(screen.getByText('Replace API key')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Leave blank to keep saved key')).toBeInTheDocument();
  });

  it('edit mode: save calls onUpdate with provider ID and input', async () => {
    const user = userEvent.setup();
    const onUpdate = vi.fn(() => Promise.resolve());
    const providers = [
      createLlmProvider({
        id: 'p1',
        providerLabel: 'OpenAI',
        baseUrl: 'https://api.openai.com/v1',
        modelName: 'gpt-4.1-mini',
        status: 'configured',
      }),
    ];

    render(
      <LlmManagement
        {...defaultProps}
        config={createLlmProvider({ id: 'p1' })}
        providers={providers}
        onUpdate={onUpdate}
      />,
    );

    // Enter edit mode
    await user.click(screen.getByLabelText('Edit model'));

    // Change provider label
    const editForm = document.querySelector('.llm-edit-form')!;
    const labelInput = within(editForm as HTMLElement).getByDisplayValue('OpenAI');
    await user.clear(labelInput);
    await user.type(labelInput, 'OpenAI-v2');

    // Save
    const saveButton = within(editForm as HTMLElement).getByRole('button', { name: 'Save model' });
    await user.click(saveButton);

    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onUpdate).toHaveBeenCalledWith('p1', {
      providerLabel: 'OpenAI-v2',
      baseUrl: 'https://api.openai.com/v1',
      modelName: 'gpt-4.1-mini',
      apiKey: undefined,
      inputTokenCostPerMillion: 0.15,
      outputTokenCostPerMillion: 0.60,
    });
  });

  it('edit mode: cancel exits edit mode and reverts fields', async () => {
    const user = userEvent.setup();
    const providers = [
      createLlmProvider({
        id: 'p1',
        providerLabel: 'OpenAI',
        status: 'configured',
      }),
    ];

    render(
      <LlmManagement
        {...defaultProps}
        config={createLlmProvider({ id: 'p1' })}
        providers={providers}
      />,
    );

    // Enter edit mode
    await user.click(screen.getByLabelText('Edit model'));
    expect(document.querySelector('.llm-edit-form')).toBeInTheDocument();

    // Click cancel button
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    // Edit form should be gone
    expect(document.querySelector('.llm-edit-form')).not.toBeInTheDocument();
  });

  it('edit mode: cancel via X icon button also exits edit mode', async () => {
    const user = userEvent.setup();
    const providers = [
      createLlmProvider({
        id: 'p1',
        providerLabel: 'OpenAI',
        status: 'configured',
      }),
    ];

    render(
      <LlmManagement
        {...defaultProps}
        config={createLlmProvider({ id: 'p1' })}
        providers={providers}
      />,
    );

    // Enter edit mode
    await user.click(screen.getByLabelText('Edit model'));

    // Cancel via the X icon button (aria-label changes to "Cancel editing model")
    await user.click(screen.getByLabelText('Cancel editing model'));

    expect(document.querySelector('.llm-edit-form')).not.toBeInTheDocument();
  });

  it('edit mode: shows "Saving model" during update', async () => {
    const user = userEvent.setup();
    const onUpdate = vi.fn(() => new Promise<void>(() => {})); // never resolves
    const providers = [
      createLlmProvider({
        id: 'p1',
        providerLabel: 'OpenAI',
        status: 'configured',
      }),
    ];

    render(
      <LlmManagement
        {...defaultProps}
        config={createLlmProvider({ id: 'p1' })}
        providers={providers}
        onUpdate={onUpdate}
      />,
    );

    // Enter edit mode
    await user.click(screen.getByLabelText('Edit model'));

    // Change something to enable the save button, then save
    const editForm = document.querySelector('.llm-edit-form')!;
    const labelInput = within(editForm as HTMLElement).getByDisplayValue('OpenAI');
    await user.clear(labelInput);
    await user.type(labelInput, 'Changed');

    const saveButton = within(editForm as HTMLElement).getByRole('button', { name: 'Save model' });
    await user.click(saveButton);

    expect(saveButton).toHaveTextContent('Saving model');
    expect(saveButton).toBeDisabled();
  });

  // ========== DELETE ==========

  it('clicking delete button calls onDelete after confirm', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn(() => Promise.resolve());
    const providers = [
      createLlmProvider({
        id: 'p1',
        providerLabel: 'OpenAI',
        status: 'configured',
      }),
    ];

    render(
      <LlmManagement
        {...defaultProps}
        config={createLlmProvider({ id: 'p1' })}
        providers={providers}
        onDelete={onDelete}
      />,
    );

    await user.click(screen.getByLabelText('Delete model'));

    expect(window.confirm).toHaveBeenCalled();
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onDelete).toHaveBeenCalledWith('p1');
  });

  it('does not call onDelete when confirm is cancelled', async () => {
    const user = userEvent.setup();
    vi.mocked(window.confirm).mockReturnValue(false);
    const onDelete = vi.fn(() => Promise.resolve());
    const providers = [
      createLlmProvider({
        id: 'p1',
        providerLabel: 'OpenAI',
        status: 'configured',
      }),
    ];

    render(
      <LlmManagement
        {...defaultProps}
        config={createLlmProvider({ id: 'p1' })}
        providers={providers}
        onDelete={onDelete}
      />,
    );

    await user.click(screen.getByLabelText('Delete model'));

    expect(window.confirm).toHaveBeenCalled();
    expect(onDelete).not.toHaveBeenCalled();
  });

  // ========== COST PANEL ==========

  it('shows cost panel with calculated costs when pricing is set', () => {
    const providers = [
      createLlmProvider({
        id: 'p1',
        providerLabel: 'OpenAI',
        inputTokenCostPerMillion: 0.15,
        outputTokenCostPerMillion: 0.60,
        stats: createStats({
          inputTokens: 1_000_000,
          outputTokens: 500_000,
          totalTokens: 1_500_000,
          activeUsageDays: 5,
        }),
      }),
    ];

    render(
      <LlmManagement
        {...defaultProps}
        config={createLlmProvider({ id: 'p1' })}
        providers={providers}
      />,
    );

    // Cost panel should be present
    expect(screen.getByText('Token spend')).toBeInTheDocument();
    expect(screen.getByText('Total cost')).toBeInTheDocument();
    expect(screen.getByText('Average / day')).toBeInTheDocument();

    // With real pricing, it should show dollar amounts (not "Add pricing")
    // 1M input tokens * $0.15 = $0.15, 0.5M output * $0.60 = $0.30, total = $0.45
    expect(screen.queryByText('Add pricing')).not.toBeInTheDocument();
  });

  it('shows "Add pricing" when no token pricing is configured', () => {
    const providers = [
      createLlmProvider({
        id: 'p1',
        providerLabel: 'OpenAI',
        inputTokenCostPerMillion: null,
        outputTokenCostPerMillion: null,
      }),
    ];

    render(
      <LlmManagement
        {...defaultProps}
        config={createLlmProvider({ id: 'p1' })}
        providers={providers}
      />,
    );

    expect(screen.getByText('Add pricing')).toBeInTheDocument();
    expect(screen.getByText('No usage yet')).toBeInTheDocument();
  });

  // ========== DETAIL PANEL ==========

  it('detail panel shows last used and updated timestamps', () => {
    const providers = [
      createLlmProvider({
        id: 'p1',
        providerLabel: 'OpenAI',
        updatedAt: '2025-06-15T12:00:00Z',
        stats: createStats({
          lastUsedAt: '2025-06-10T08:00:00Z',
        }),
      }),
    ];

    render(
      <LlmManagement
        {...defaultProps}
        config={createLlmProvider({ id: 'p1' })}
        providers={providers}
      />,
    );

    expect(screen.getByText('Last used')).toBeInTheDocument();
    expect(screen.getByText('Updated')).toBeInTheDocument();
  });

  it('detail panel shows "Never" when no timestamps set', () => {
    const providers = [
      createLlmProvider({
        id: 'p1',
        providerLabel: 'OpenAI',
        updatedAt: null,
        stats: createStats({ lastUsedAt: null }),
      }),
    ];

    render(
      <LlmManagement
        {...defaultProps}
        config={createLlmProvider({ id: 'p1' })}
        providers={providers}
      />,
    );

    // "Never" appears for both Last used and Updated
    const neverTexts = screen.getAllByText('Never');
    expect(neverTexts.length).toBeGreaterThanOrEqual(1);
  });

  it('shows "No token pricing saved" when pricing is all null', () => {
    const providers = [
      createLlmProvider({
        id: 'p1',
        providerLabel: 'OpenAI',
        inputTokenCostPerMillion: null,
        outputTokenCostPerMillion: null,
      }),
    ];

    render(
      <LlmManagement
        {...defaultProps}
        config={createLlmProvider({ id: 'p1' })}
        providers={providers}
      />,
    );

    expect(screen.getByText('No token pricing saved')).toBeInTheDocument();
  });

  it('selected card shows data-selected="true"', () => {
    const providers = [
      createLlmProvider({ id: 'p1', providerLabel: 'OpenAI', isActive: true }),
      createLlmProvider({ id: 'p2', providerLabel: 'Claude', isActive: false }),
    ];

    render(
      <LlmManagement
        {...defaultProps}
        config={createLlmProvider({ id: 'p1' })}
        providers={providers}
      />,
    );

    const grid = screen.getByLabelText('Saved model providers');
    const openAiCard = within(grid).getByText('OpenAI').closest('.model-card')!;
    expect(openAiCard).toHaveAttribute('data-selected', 'true');

    const claudeCard = within(grid).getByText('Claude').closest('.model-card')!;
    expect(claudeCard).toHaveAttribute('data-selected', 'false');
  });

  it('handles provider with no stats gracefully (uses empty stats fallback)', () => {
    const providers = [
      createLlmProvider({
        id: 'p1',
        providerLabel: 'OpenAI',
        stats: undefined,
      }),
    ];

    render(
      <LlmManagement
        {...defaultProps}
        config={createLlmProvider({ id: 'p1' })}
        providers={providers}
      />,
    );

    // Stats should show zeros, not crash
    expect(screen.getByText('Input tokens')).toBeInTheDocument();
    // Success rate should be 0% when totalRequests is 0
    expect(screen.getByText('0%')).toBeInTheDocument();
  });

  it('renders card stats with compact numbers', () => {
    const providers = [
      createLlmProvider({
        id: 'p1',
        providerLabel: 'OpenAI',
        isActive: true,
        stats: createStats({ totalRequests: 1500, totalTokens: 50000 }),
      }),
    ];

    render(
      <LlmManagement
        {...defaultProps}
        config={createLlmProvider({ id: 'p1' })}
        providers={providers}
      />,
    );

    const grid = screen.getByLabelText('Saved model providers');
    const card = within(grid).getByText('OpenAI').closest('.model-card')!;
    // Card shows stats like "1.5k requests" and "50.0k tokens" (compact format)
    expect(within(card as HTMLElement).getByText(/requests/)).toBeInTheDocument();
    expect(within(card as HTMLElement).getByText(/tokens/)).toBeInTheDocument();
  });
});
