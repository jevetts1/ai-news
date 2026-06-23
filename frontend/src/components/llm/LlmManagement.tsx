import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  CircleDollarSign,
  Eye,
  EyeOff,
  KeyRound,
  LockKeyhole,
  MousePointer2,
  Pencil,
  Save,
  Server,
  Trash2,
  X,
} from 'lucide-react';
import type {
  LlmProviderConfig,
  LlmProviderInput,
  LlmProviderStats,
  LlmProviderUpdateInput,
} from '../../types/news';
import { formatCompactNumber, formatSyncTime } from '../../utils/formatters';

interface LlmManagementProps {
  config: LlmProviderConfig;
  providers: LlmProviderConfig[];
  onSave: (input: LlmProviderInput) => Promise<void>;
  onSetActive: (providerId: string) => Promise<void>;
  onUpdate: (providerId: string, input: LlmProviderUpdateInput) => Promise<void>;
  onDelete: (providerId: string) => Promise<void>;
}

const emptyStats: LlmProviderStats = {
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
};

const formatNumber = (value: number) => new Intl.NumberFormat().format(value);
const formatCost = (value: number) => new Intl.NumberFormat(undefined, {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: value > 0 && value < 0.01 ? 4 : 2,
  maximumFractionDigits: value > 0 && value < 0.01 ? 4 : 2,
}).format(value);
const parseOptionalCost = (value: string) => {
  const trimmedValue = value.trim();

  if (!trimmedValue) {
    return null;
  }

  const parsedValue = Number(trimmedValue);
  return Number.isFinite(parsedValue) && parsedValue >= 0 ? parsedValue : null;
};
const formatCostInputValue = (value: number | null) => value === null ? '' : String(value);

export const LlmManagement = ({ config, providers, onSave, onSetActive, onUpdate, onDelete }: LlmManagementProps) => {
  const [providerLabel, setProviderLabel] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [modelName, setModelName] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [inputTokenCost, setInputTokenCost] = useState('');
  const [outputTokenCost, setOutputTokenCost] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [selectedProviderId, setSelectedProviderId] = useState(config.id);
  const [isEditingProvider, setIsEditingProvider] = useState(false);
  const [editProviderLabel, setEditProviderLabel] = useState('');
  const [editBaseUrl, setEditBaseUrl] = useState('');
  const [editModelName, setEditModelName] = useState('');
  const [editApiKey, setEditApiKey] = useState('');
  const [editInputTokenCost, setEditInputTokenCost] = useState('');
  const [editOutputTokenCost, setEditOutputTokenCost] = useState('');
  const [showEditApiKey, setShowEditApiKey] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const selectedProvider =
    providers.find((provider) => provider.id === selectedProviderId) ??
    providers.find((provider) => provider.isActive) ??
    providers[0] ??
    config;
  const stats = selectedProvider.stats ?? emptyStats;
  const successRate = stats.totalRequests
    ? Math.round((stats.successfulRequests / stats.totalRequests) * 100)
    : 0;
  const inputCostPerMillion = selectedProvider.inputTokenCostPerMillion ?? 0;
  const outputCostPerMillion = selectedProvider.outputTokenCostPerMillion ?? 0;
  const hasPricing = selectedProvider.inputTokenCostPerMillion !== null || selectedProvider.outputTokenCostPerMillion !== null;
  const totalCost = (stats.inputTokens / 1_000_000) * inputCostPerMillion + (stats.outputTokens / 1_000_000) * outputCostPerMillion;
  const averageDailyCost = stats.activeUsageDays > 0 ? totalCost / stats.activeUsageDays : 0;

  useEffect(() => {
    setSelectedProviderId(config.id);
  }, [config.id]);

  useEffect(() => {
    if (!isEditingProvider) {
      setEditProviderLabel(selectedProvider.providerLabel);
      setEditBaseUrl(selectedProvider.baseUrl);
      setEditModelName(selectedProvider.modelName);
      setEditApiKey('');
      setEditInputTokenCost(formatCostInputValue(selectedProvider.inputTokenCostPerMillion));
      setEditOutputTokenCost(formatCostInputValue(selectedProvider.outputTokenCostPerMillion));
      setShowEditApiKey(false);
    }
  }, [
    isEditingProvider,
    selectedProvider.baseUrl,
    selectedProvider.inputTokenCostPerMillion,
    selectedProvider.modelName,
    selectedProvider.outputTokenCostPerMillion,
    selectedProvider.providerLabel,
  ]);

  const canSave = useMemo(
    () =>
      providerLabel.trim().length > 0 &&
      baseUrl.trim().length > 0 &&
      modelName.trim().length > 0 &&
      apiKey.trim().length > 0,
    [apiKey, baseUrl, modelName, providerLabel],
  );
  const canUpdate = useMemo(
    () =>
      selectedProvider.status === 'configured' &&
      editProviderLabel.trim().length > 0 &&
      editBaseUrl.trim().length > 0 &&
      editModelName.trim().length > 0,
    [editBaseUrl, editModelName, editProviderLabel, selectedProvider.status],
  );

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!canSave) {
      return;
    }

    setIsSaving(true);
    await onSave({
      providerLabel,
      baseUrl,
      modelName,
      apiKey,
      inputTokenCostPerMillion: parseOptionalCost(inputTokenCost),
      outputTokenCostPerMillion: parseOptionalCost(outputTokenCost),
    });
    setProviderLabel('');
    setBaseUrl('');
    setModelName('');
    setApiKey('');
    setInputTokenCost('');
    setOutputTokenCost('');
    setShowApiKey(false);
    setIsSaving(false);
  };

  const handleUpdate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!canUpdate || !selectedProvider.id) {
      return;
    }

    setIsUpdating(true);
    try {
      await onUpdate(selectedProvider.id, {
        providerLabel: editProviderLabel,
        baseUrl: editBaseUrl,
        modelName: editModelName,
        apiKey: editApiKey.trim() || undefined,
        inputTokenCostPerMillion: parseOptionalCost(editInputTokenCost),
        outputTokenCostPerMillion: parseOptionalCost(editOutputTokenCost),
      });
      setIsEditingProvider(false);
      setEditApiKey('');
      setShowEditApiKey(false);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedProvider.id) {
      return;
    }

    if (!window.confirm(`Delete ${selectedProvider.providerLabel}? Syncing will use another saved model if one exists.`)) {
      return;
    }

    setIsDeleting(true);
    try {
      await onDelete(selectedProvider.id);
      setIsEditingProvider(false);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="llm-layout">
      <form className="llm-form" onSubmit={handleSubmit}>
        <div className="llm-form__header">
          <h2>Add a new model endpoint</h2>
          <p>Models stay saved in your profile; this form creates a new model card.</p>
        </div>

        <label>
          Provider label
          <div className="input-with-icon">
            <Activity size={17} aria-hidden="true" />
            <input
              value={providerLabel}
              onChange={(event) => setProviderLabel(event.target.value)}
              placeholder="e.g. OpenAI, Claude, ..."
              autoComplete="off"
            />
          </div>
        </label>

        <label>
          Endpoint base URL
          <div className="input-with-icon">
            <Server size={17} aria-hidden="true" />
            <input
              value={baseUrl}
              onChange={(event) => setBaseUrl(event.target.value)}
              placeholder="e.g. https://api.openai.com/v1"
              type="url"
              autoComplete="off"
            />
          </div>
        </label>

        <label>
          Model name
          <div className="input-with-icon">
            <KeyRound size={17} aria-hidden="true" />
            <input
              value={modelName}
              onChange={(event) => setModelName(event.target.value)}
              placeholder="e.g. gpt-4.1-mini"
              autoComplete="off"
            />
          </div>
        </label>

        <label>
          API key
          <div className="secret-field">
            <LockKeyhole size={17} aria-hidden="true" />
            <input
              value={apiKey}
              onChange={(event) => setApiKey(event.target.value)}
              placeholder="Enter API key"
              type={showApiKey ? 'text' : 'password'}
              autoComplete="new-password"
              spellCheck="false"
            />
            <button
              type="button"
              className="icon-button"
              onClick={() => setShowApiKey((current) => !current)}
              aria-label={showApiKey ? 'Hide API key' : 'Show API key'}
              title={showApiKey ? 'Hide API key' : 'Show API key'}
            >
              {showApiKey ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
            </button>
          </div>
        </label>

        <div className="llm-pricing-fields" aria-label="Optional token pricing">
          <div className="llm-pricing-fields__header">
            <span>Optional token pricing</span>
            <small>Leave blank to skip cost tracking.</small>
          </div>
          <label>
            Input cost / 1M
            <div className="input-with-icon">
              <CircleDollarSign size={17} aria-hidden="true" />
              <input
                value={inputTokenCost}
                onChange={(event) => setInputTokenCost(event.target.value)}
                placeholder="e.g. 0.15"
                type="number"
                min="0"
                step="0.0001"
              />
            </div>
          </label>

          <label>
            Output cost / 1M
            <div className="input-with-icon">
              <CircleDollarSign size={17} aria-hidden="true" />
              <input
                value={outputTokenCost}
                onChange={(event) => setOutputTokenCost(event.target.value)}
                placeholder="e.g. 0.60"
                type="number"
                min="0"
                step="0.0001"
              />
            </div>
          </label>
        </div>

        <button type="submit" className="primary-button" disabled={!canSave || isSaving}>
          <CheckCircle2 size={16} aria-hidden="true" />
          {isSaving ? 'Adding model' : 'Add new model'}
        </button>
      </form>

      <div className="llm-console">
        <section className="model-card-grid" aria-label="Saved model providers">
          {providers.length === 0 ? (
            <div className="llm-status">
              <div className="llm-status__badge" data-configured="false">Action required</div>
              <p className="llm-empty-copy">Save an endpoint to create your first model card.</p>
            </div>
          ) : (
            providers.map((provider) => {
              const providerStats = provider.stats ?? emptyStats;
              return (
                <button
                  type="button"
                  className="model-card"
                  data-active={provider.isActive}
                  data-selected={provider.id === selectedProvider.id}
                  onClick={() => setSelectedProviderId(provider.id)}
                  key={provider.id || `${provider.providerLabel}-${provider.modelName}-${provider.baseUrl}`}
                >
                  <span className="model-card__topline">
                    <span>{provider.providerLabel}</span>
                    {provider.isActive ? <strong>Active</strong> : null}
                  </span>
                  <b>{provider.modelName}</b>
                  <small>{provider.baseUrl}</small>
                  <span className="model-card__stats">
                    <span>{formatCompactNumber(providerStats.totalRequests)} requests</span>
                    <span>{formatCompactNumber(providerStats.totalTokens)} tokens</span>
                  </span>
                </button>
              );
            })
          )}
        </section>

        <section className="llm-status" aria-label="LLM provider details">
          <div className="llm-detail__header">
            <div>
              <div className="llm-status__badge" data-configured={selectedProvider.status === 'configured'}>
                {selectedProvider.isActive ? 'Active provider' : selectedProvider.status === 'configured' ? 'Saved provider' : 'Action required'}
              </div>
              <h2>{selectedProvider.providerLabel || 'No provider selected'}</h2>
              <p>{selectedProvider.modelName || 'No model selected'}</p>
            </div>
            {selectedProvider.status === 'configured' ? (
              <div className="llm-detail__actions">
                {!selectedProvider.isActive ? (
                  <button
                    type="button"
                    className="ghost-button"
                    onClick={() => onSetActive(selectedProvider.id)}
                    disabled={!selectedProvider.id}
                  >
                    <MousePointer2 size={16} aria-hidden="true" />
                    Set active
                  </button>
                ) : null}
                <button
                  type="button"
                  className="icon-button"
                  onClick={() => setIsEditingProvider((current) => !current)}
                  disabled={!selectedProvider.id}
                  aria-label={isEditingProvider ? 'Cancel editing model' : 'Edit model'}
                  title={isEditingProvider ? 'Cancel editing model' : 'Edit model'}
                >
                  {isEditingProvider ? <X size={17} aria-hidden="true" /> : <Pencil size={17} aria-hidden="true" />}
                </button>
                <button
                  type="button"
                  className="icon-button icon-button--danger"
                  onClick={handleDelete}
                  disabled={!selectedProvider.id || isDeleting}
                  aria-label="Delete model"
                  title="Delete model"
                >
                  <Trash2 size={17} aria-hidden="true" />
                </button>
              </div>
            ) : null}
          </div>

          {isEditingProvider ? (
            <form className="llm-edit-form" onSubmit={handleUpdate}>
              <label>
                Provider label
                <input
                  value={editProviderLabel}
                  onChange={(event) => setEditProviderLabel(event.target.value)}
                />
              </label>
              <label>
                Endpoint base URL
                <input
                  value={editBaseUrl}
                  onChange={(event) => setEditBaseUrl(event.target.value)}
                  type="url"
                />
              </label>
              <label>
                Model name
                <input
                  value={editModelName}
                  onChange={(event) => setEditModelName(event.target.value)}
                />
              </label>
              <label>
                Replace API key
                <div className="secret-field">
                  <LockKeyhole size={17} aria-hidden="true" />
                  <input
                    value={editApiKey}
                    onChange={(event) => setEditApiKey(event.target.value)}
                    placeholder="Leave blank to keep saved key"
                    type={showEditApiKey ? 'text' : 'password'}
                    autoComplete="new-password"
                    spellCheck="false"
                  />
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => setShowEditApiKey((current) => !current)}
                    aria-label={showEditApiKey ? 'Hide replacement API key' : 'Show replacement API key'}
                    title={showEditApiKey ? 'Hide replacement API key' : 'Show replacement API key'}
                  >
                    {showEditApiKey ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                  </button>
                </div>
              </label>
              <div className="llm-edit-form__pricing-note">
                <span>Optional token pricing</span>
                <small>Leave either field blank to treat that side as zero cost.</small>
              </div>
              <label>
                Input cost / 1M
                <input
                  value={editInputTokenCost}
                  onChange={(event) => setEditInputTokenCost(event.target.value)}
                  placeholder="Optional"
                  type="number"
                  min="0"
                  step="0.0001"
                />
              </label>
              <label>
                Output cost / 1M
                <input
                  value={editOutputTokenCost}
                  onChange={(event) => setEditOutputTokenCost(event.target.value)}
                  placeholder="Optional"
                  type="number"
                  min="0"
                  step="0.0001"
                />
              </label>
              <div className="llm-edit-form__actions">
                <button type="submit" className="primary-button" disabled={!canUpdate || isUpdating}>
                  <Save size={16} aria-hidden="true" />
                  {isUpdating ? 'Saving model' : 'Save model'}
                </button>
                <button type="button" className="ghost-button" onClick={() => setIsEditingProvider(false)}>
                  <X size={16} aria-hidden="true" />
                  Cancel
                </button>
              </div>
            </form>
          ) : null}

          <div className="llm-stat-grid">
            <div><span>Input tokens</span><strong>{formatNumber(stats.inputTokens)}</strong></div>
            <div><span>Output tokens</span><strong>{formatNumber(stats.outputTokens)}</strong></div>
            <div><span>Total tokens</span><strong>{formatNumber(stats.totalTokens)}</strong></div>
            <div><span>Total requests</span><strong>{formatNumber(stats.totalRequests)}</strong></div>
            <div><span>Success rate</span><strong>{successRate}%</strong></div>
            <div><span>Failures</span><strong>{formatNumber(stats.failedRequests)}</strong></div>
            <div><span>Avg latency</span><strong>{formatNumber(stats.averageLatencyMs)} ms</strong></div>
            <div><span>Article parses</span><strong>{formatNumber(stats.articleParseRequests)}</strong></div>
            <div><span>Briefings</span><strong>{formatNumber(stats.briefingRequests)}</strong></div>
          </div>

          <div className="llm-cost-panel">
            <div className="llm-cost-panel__header">
              <span className="eyebrow">Cost</span>
              <h3>Token spend</h3>
            </div>
            <div className="llm-cost-grid">
              <div>
                <span>Total cost</span>
                <strong>{hasPricing ? formatCost(totalCost) : 'Add pricing'}</strong>
              </div>
              <div>
                <span>Average / day</span>
                <strong>{hasPricing && stats.activeUsageDays > 0 ? formatCost(averageDailyCost) : 'No usage yet'}</strong>
              </div>
              <div>
                <span>Average / sync</span>
                <strong>Not tracked</strong>
              </div>
            </div>
          </div>

          <dl>
            <div>
              <dt>Pricing</dt>
              <dd>
                {hasPricing
                  ? `${formatCost(inputCostPerMillion)} input / 1M, ${formatCost(outputCostPerMillion)} output / 1M`
                  : 'No token pricing saved'}
              </dd>
            </div>
            <div>
              <dt>Base URL</dt>
              <dd>{selectedProvider.baseUrl || 'No endpoint saved'}</dd>
            </div>
            <div>
              <dt>API key</dt>
              <dd>{selectedProvider.apiKeyPreview || 'No key saved'}</dd>
            </div>
            <div>
              <dt>Last used</dt>
              <dd>{stats.lastUsedAt ? formatSyncTime(stats.lastUsedAt) : 'Never'}</dd>
            </div>
            <div>
              <dt>Updated</dt>
              <dd>{selectedProvider.updatedAt ? formatSyncTime(selectedProvider.updatedAt) : 'Never'}</dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  );
};