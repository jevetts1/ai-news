import { useState } from 'react';
import {
  RefreshCw,
  CheckCircle,
  AlertCircle,
  ChevronUp,
  ChevronDown,
  XCircle,
} from 'lucide-react';
import type { SyncProgressEvent, FeedSyncResult } from '../../types/news';
import { formatSyncTime } from '../../utils/formatters';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface SyncIndicatorProps {
  isSyncing: boolean;
  isSyncingHeadlines: boolean;
  syncProgress: SyncProgressEvent | null;
  latestSourceSyncAt: string | null;
  lastSyncResult: FeedSyncResult | null;
  syncingSourceName: string | null;
  onSync: () => void;
  onCancel: () => void;
  onDismiss: () => void;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

type SyncState = 'idle' | 'active' | 'complete';

function deriveState(
  isSyncing: boolean,
  isSyncingHeadlines: boolean,
  lastSyncResult: FeedSyncResult | null,
): SyncState {
  if (isSyncing || isSyncingHeadlines) return 'active';
  if (lastSyncResult) return 'complete';
  return 'idle';
}

function computePercent(syncProgress: SyncProgressEvent | null): number {
  if (!syncProgress) return 0;
  if (syncProgress.status === 'completed') return 100;
  if (syncProgress.total) {
    return Math.min(100, Math.round(((syncProgress.current ?? 0) / syncProgress.total) * 100));
  }
  return 12;
}

function buildActiveLabel(
  syncingSourceName: string | null,
  isSyncingHeadlines: boolean,
  syncProgress: SyncProgressEvent | null,
): string {
  if (syncProgress?.status === 'canceling') return 'Canceling';
  if (syncingSourceName) return `Syncing ${syncingSourceName}`;
  if (isSyncingHeadlines) {
    if (syncProgress?.phase === 'building_briefing') return "Building today's brief";
    return 'Generating headlines';
  }
  return 'Syncing articles';
}

function buildCompleteSummary(lastSyncResult: FeedSyncResult): string {
  const { sourceCount, failures, persisted } = lastSyncResult;
  if (persisted === 0 && sourceCount > 0) {
    return 'Sync failed — no articles persisted';
  }
  if (failures.length > 0) {
    return `Synced ${sourceCount} feeds, ${failures.length} errors`;
  }
  return `Synced ${sourceCount} feeds`;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export const SyncIndicator = ({
  isSyncing,
  isSyncingHeadlines,
  syncProgress,
  latestSourceSyncAt,
  lastSyncResult,
  syncingSourceName,
  onSync,
  onCancel,
  onDismiss,
}: SyncIndicatorProps) => {
  const [expanded, setExpanded] = useState(false);
  const state = deriveState(isSyncing, isSyncingHeadlines, lastSyncResult);
  const percent = computePercent(syncProgress);

  const isExpandable = state !== 'idle';

  const toggle = () => {
    if (isExpandable) setExpanded((prev) => !prev);
  };

  const chevronToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    setExpanded((prev) => !prev);
  };

  // ------------------------------------------------------------------
  // Render helpers
  // ------------------------------------------------------------------

  const renderCollapsedContent = () => {
    switch (state) {
      case 'idle':
        return (
          <>
            <span className="sync-indicator__label">
              Last sync
              {latestSourceSyncAt ? (
                <small>{formatSyncTime(latestSourceSyncAt)}</small>
              ) : (
                <small>Never</small>
              )}
            </span>
            <button
              type="button"
              className="sync-indicator__btn sync-indicator__btn--icon"
              aria-label="Sync"
              onClick={(e) => {
                e.stopPropagation();
                onSync();
              }}
            >
              <RefreshCw
                size={16}
                aria-hidden="true"
                className={isSyncing || isSyncingHeadlines ? 'is-spinning' : undefined}
              />
            </button>
          </>
        );

      case 'active':
        return (
          <div className="sync-indicator__bar">
            <div className="sync-indicator__track" aria-hidden="true">
              <span className="sync-indicator__track-fill" style={{ width: `${percent}%` }} />
            </div>
            <span className="sync-indicator__pct">{percent}%</span>
          </div>
        );

      case 'complete': {
        const result = lastSyncResult!;
        const failures = result.failures;
        const allOk = failures.length === 0;
        const allFailed = result.persisted === 0 && result.sourceCount > 0;
        return (
          <div className="sync-indicator__badge">
            {allOk && (
              <CheckCircle size={18} className="sync-indicator__icon--success" aria-label="Sync succeeded" />
            )}
            {!allOk && !allFailed && (
              <>
                <AlertCircle size={18} className="sync-indicator__icon--error" aria-label={`${failures.length} errors`} />
                <span className="sync-indicator__badge-count">{failures.length}</span>
              </>
            )}
            {allFailed && (
              <AlertCircle size={18} className="sync-indicator__icon--error" aria-label="Sync failed — no articles persisted" />
            )}
          </div>
        );
      }
    }
  };

  const renderExpandedContent = () => {
    if (!expanded) return null;

    switch (state) {
      case 'active':
        return (
          <div className="sync-indicator__body">
            <div className="sync-indicator__label-row">
              <div className="sync-indicator__label sync-indicator__label--lg">
                {buildActiveLabel(syncingSourceName, isSyncingHeadlines, syncProgress)}
              </div>
              <button
                type="button"
                className="sync-indicator__btn sync-indicator__btn--cancel-icon"
                aria-label="Cancel sync"
                title="Cancel sync"
                onClick={(e) => {
                  e.stopPropagation();
                  onCancel();
                }}
              >
                <XCircle size={14} aria-hidden="true" />
              </button>
            </div>
            <div className="sync-indicator__bar sync-indicator__bar--expanded">
              <div className="sync-indicator__track" aria-hidden="true">
                <span className="sync-indicator__track-fill" style={{ width: `${percent}%` }} />
              </div>
              <span className="sync-indicator__pct">{percent}%</span>
            </div>
          </div>
        );

      case 'complete':
        return (
          <div className="sync-indicator__body">
            <div className="sync-indicator__label sync-indicator__label--lg">
              {buildCompleteSummary(lastSyncResult!)}
            </div>
            <div className="sync-indicator__actions">
              <button
                type="button"
                className="sync-indicator__btn sync-indicator__btn--dismiss"
                onClick={(e) => {
                  e.stopPropagation();
                  onDismiss();
                }}
              >
                Dismiss
              </button>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  // ------------------------------------------------------------------
  // Main render
  // ------------------------------------------------------------------

  return (
    <div className="sync-indicator" data-state={state}>
      <div
        className="sync-indicator__row"
        role={isExpandable ? 'button' : undefined}
        tabIndex={isExpandable ? 0 : undefined}
        onClick={toggle}
        onKeyDown={(e) => {
          if (isExpandable && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            toggle();
          }
        }}
      >
        {renderCollapsedContent()}

        {isExpandable && (
          <button
            type="button"
            className="sync-indicator__chevron"
            aria-label={expanded ? 'Collapse' : 'Expand'}
            onClick={chevronToggle}
          >
            {expanded ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
          </button>
        )}
      </div>

      {renderExpandedContent()}
    </div>
  );
};
