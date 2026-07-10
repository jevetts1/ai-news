## Problem Statement

The sync progress bar and completion status are rendered inline in the main content area across four separate view paths (home, today's articles, today's brief, source detail). This causes layout shift as content jumps when the indicator appears or disappears. The progress is only visible on the current page — navigating away while a sync runs means losing sight of it. There is no persistent indication of sync health when the system is idle.

## Solution

Extract sync progress and status into a single **SyncIndicator** component that lives in the app chrome — a reserved slot in the sidebar on desktop, and a floating pill on mobile. The indicator has three states (idle, active, complete) with a collapsed/expanded display model. A single "Sync" button triggers the full headline sync pipeline (feeds → brief generation), replacing the separate "Feed sync" and "Briefing sync" buttons in the indicator. Per-source sync remains independent and does not trigger briefing generation.

## User Stories

1. As a user, I want to see sync progress no matter which page I'm on, so that I can navigate the app freely while a sync runs in the background.

2. As a user, I want the sync indicator to have a fixed position that doesn't shift page content, so that the UI remains stable whether a sync is running or not.

3. As a user, I want a glanceable collapsed view showing just the progress bar and percentage, so that the indicator stays compact when I don't need details.

4. As a user, I want to expand the indicator to see which source or phase is currently being processed, so that I know what the system is doing.

5. As a user, I want to cancel a running sync from the expanded view, so that I can stop a long-running job.

6. As a user, I want to see a clear completion summary when a sync finishes, including success or error counts, so that I know the outcome at a glance.

7. As a user, I want the completion summary to persist until I manually dismiss it, so that I don't miss the result if I wasn't watching.

8. As a user, I want to dismiss the completion summary when I'm done reviewing it, returning the indicator to its idle state.

9. As a user, I want to see the last feed sync time when the system is idle, so that I know how fresh my data is without starting a sync.

10. As a user, I want a single "Sync" button in the indicator that runs the full pipeline (feeds + briefing), so that I don't need to trigger multiple separate actions.

11. As a user, I want the old "Sync feeds" and "Generate brief" buttons to remain available in their respective content sections (today's articles page, brief page), so that I can still trigger sync from where I'm working.

12. As a mobile user, I want a floating pill at the bottom of the screen that shows sync progress, so that I can monitor sync without opening the sidebar drawer.

13. As a mobile user, I want to be able to dismiss the completion pill on mobile, so that it doesn't obstruct content after sync finishes.

14. As a mobile user, I want the idle sync status (last sync time + sync button) visible inside the sidebar drawer, so that I can check sync health when I open the menu.

15. As a user, I want the indicator to be pill-shaped with rounded corners, so that it integrates cleanly with the sidebar's aesthetic.

16. As a user per-source syncing, I want the indicator to show progress for that specific source's sync, so that I know when my single-source refresh is complete.

## Implementation Decisions

### New component: SyncIndicator

A single component extracted from the inlined JSX currently in `App.tsx`. It receives sync state via props and handles all three states (idle, active, complete). The collapsed/expanded toggle is internal component state.

**Props:**
- `isSyncing: boolean` — any sync is in progress (feed or headline)
- `isSyncingHeadlines: boolean` — headline sync specifically active
- `syncProgress: SyncProgressEvent | null` — live progress data from polling
- `latestSourceSyncAt: string | null` — last feed sync timestamp for idle display
- `syncError: string | null` — last sync error message
- `lastSyncResult: FeedSyncResult | null` — completed sync counts and failures
- `syncingSourceName: string | null` — name of the source being synced (for per-source sync)
- `onSync: () => void` — triggers the unified "Sync" action
- `onCancel: () => void` — cancels the running sync

**Three states:**

| State | Trigger | Collapsed | Expanded | Dismissible |
|-------|---------|-----------|----------|-------------|
| **Idle** | `isSyncing === false` and no unacknowledged result | Last sync time + Sync button | N/A | No |
| **Active** | `isSyncing === true` | Progress bar + percentage | Bar + human-readable label + Cancel button | No (cancel is available) |
| **Complete** | `isSyncing === false` and unacknowledged result | Green checkmark or red badge with error count | "Synced X feeds" or "Synced X feeds, Y errors" + Dismiss button | Yes |

**Human-readable labels (expanded active view):**
- Per-source: `"Syncing {sourceName}"`
- Headline phase: `"Generating headlines"`, `"Building today's brief"`
- Generic feed sync: `"Syncing articles"`
- Cancel phase: `"Canceling"`
- Raw phase strings from the backend are translated, not shown verbatim.

**Completion badge:**
- All success: green checkmark, no count
- Partial errors: red badge with error count (e.g., "3")
- All failed: red exclamation indicator
- No stack traces, no raw URLs, no developer error dumps are shown.

**Dismiss behavior:** Clicking dismiss in the complete state transitions the indicator back to Idle state. The next sync completion creates a fresh complete state.

### Unified sync trigger

The SyncIndicator's "Sync" button always calls the headline sync pipeline (`syncHeadlines()` with no `briefingOnly` flag), which internally syncs feeds → generates briefings. The separate "Sync feeds" and "Generate brief" buttons are removed from the indicator itself but remain in their respective content sections (today's articles PageHeader, brief PageHeader) as secondary triggers.

On completion, the frontend already calls `refreshNewsData()` which refetches articles, sources, and briefing — no change needed.

### Desktop placement: Sidebar slot

The SyncIndicator is rendered inside `AppShell`, between the `.brand` section and `.sidebar__nav` section. A reserved container holds it with fixed height matching the expanded state, so the nav items never shift position. When idle, the container shows the idle state content in the same space.

### Mobile placement: Floating pill

A fixed-position element anchored to the bottom of the viewport, rendered inside `AppShell` alongside the sidebar. Shown only during active and complete states (not idle). The idle/complete status is also visible inside the sidebar drawer when opened. The pill slides up on appear and slides away on dismiss, with a CSS transition.

### Per-source sync

When `syncingSourceName` is set (per-source sync via source detail page), the active state label reads "Syncing {sourceName}" and the completion state is shown normally. The per-source sync trigger on the source detail page continues to call `syncFeeds(sourceId)` directly — the SyncIndicator simply reflects the progress.

### What is removed from App.tsx

- The inline `syncProgressPanel` JSX (lines 531-548)
- The inline `syncStatus` JSX (lines 491-519)
- The `syncActivityPanel` composition (line 549)
- The four render sites of `syncActivityPanel` in the view paths (lines 610, 676, 701, 744)
- The `articleSyncAction` and `headlineSyncAction` JSX that was passed to PageHeader (lines 550-598) — these are replaced by the SyncIndicator's unified button, but the existing sync-action-style buttons remain in PageHeader for direct access

### What stays

- The `useNewsData` hook — no changes to sync state management
- The backend — zero changes
- The source detail per-source sync trigger — unchanged
- The existing "Feed sync" / "Briefing" buttons in PageHeader actions of today and brief views — these remain as direct-access alternatives to the sidebar indicator's button

## Testing Decisions

The SyncIndicator component should have unit tests following the project's existing Vitest + React Testing Library + userEvent patterns (see `AppShell.test.tsx` for prior art).

**Test runner:** `vitest` (configured in `vitest.config.ts`, environment: jsdom)

**Test file:** `frontend/src/components/layout/SyncIndicator.test.tsx`

**Test structure:**
- Render the component with mock props for each of the three states
- Assert correct collapsed/expanded rendering
- Simulate click to toggle between collapsed and expanded
- Simulate cancel click in expanded active state
- Simulate dismiss click in expanded complete state
- Verify human-readable label display for per-source, headline, and generic feed sync
- Verify completion badge rendering (success, partial errors, all failed)
- Verify idle state shows last sync time and sync button

**What makes a good test:** Test the component's externally observable behavior — what the user sees and can interact with. Do not test internal React state directly; assert via rendered DOM.

## Out of Scope

- Per-source error display on the Sources page (tracked separately — see `/tmp/opencode/handoff-per-source-error-display.md`)
- Backend changes — the sync pipeline and API remain unchanged
- Adding a `generated_at` timestamp to the DailyBriefing model
- Dark mode or theme variations beyond the existing stylesheet
- The automatic sync orchestration logic in `App.tsx` — unchanged
- Changing the `useNewsData` hook's internal logic — it already exposes all needed state
