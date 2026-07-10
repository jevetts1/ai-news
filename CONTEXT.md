# Domain Glossary

## Core Entities

- **Feed source** — An RSS/Atom feed URL that the system monitors. Has a name, URL, category hint, enabled flag, and per-source sync history including `lastSyncedAt`.
- **Article** — A single news item ingested from a feed source. After crawling and LLM parsing, it becomes a `ParsedArticle` with summary, relevance score, impact score, and category tags.
- **Daily Briefing (brief)** — An LLM-generated summary of the day's top articles. Generated in two flavors (impact-focused and relevance-focused), each persisted separately. Drives both the Home page headline and the Brief tab. Not to be confused with a "home edition" — they are the same concept.
- **Sync** — The pipeline that fetches feeds, crawls articles, parses them via LLM, and generates the daily briefing. A sync job encompasses the full chain: feeds → articles → briefing. Per-source sync is a lighter variant that skips briefing generation.

## Sync States

- **Sync indicator** — The persistent UI widget (sidebar on desktop, floating pill on mobile) that surfaces sync status app-wide. It has three states:
  - **Idle** — No sync running. Shows last feed sync timestamp and a button to start a sync.
  - **Active** — A sync job is in progress. Shows a progress bar, human-readable phase label, and cancel button.
  - **Complete** — A sync job finished. Shows a success/error summary. Persists until manually dismissed.
- **Sync progress event** — A polling update from the backend carrying `status`, `phase`, `message`, `current`, and `total`. The frontend translates raw phase strings into user-facing labels.
- **Collapsed / Expanded** — The two display modes of the sync indicator. Collapsed shows only the progress bar and percentage. Expanded adds the human-readable label and cancel action.

## UI Surfaces

- **Sidebar** — The fixed left navigation panel (264px, desktop-only). Contains brand, nav links, sync indicator slot, and account chip. On mobile, it becomes a slide-out drawer triggered by the hamburger button.
- **Mobile pill** — A floating, fixed-position widget anchored to the bottom of the viewport on mobile. Shows sync progress during active/complete states. Dismissible on completion. Supplements the sidebar drawer (which shows idle and completion state when opened).
