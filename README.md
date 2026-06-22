# Signal Desk Frontend

For Azure Container Apps deployment, see [AZURE_DEPLOYMENT.md](AZURE_DEPLOYMENT.md).

React + TypeScript UI for a customizable news page backed by a future RSS -> LLM -> parsed stories pipeline.

## Structure

- `src/types/news.ts`: backend-facing article, score, source, and filter contracts.
- `src/services/newsApi.ts`: mock API adapter. Swap this module for real backend calls when the pipeline is ready.
- `src/services/authApi.ts`: mock auth adapter. Replace these methods with Supabase Auth calls when Supabase is configured.
- `src/services/preferencesApi.ts`: mock per-user interest storage. Replace with a Supabase preferences table when persistence is ready.
- `src/data/mockNews.ts`: realistic scored article and RSS source fixtures.
- `src/data/defaultInterests.ts`: default news categories and the minimum interest count.
- `src/hooks`: data loading, read-state updates, and article filtering/sorting.
- `src/components/auth`: login screen and authenticated entry point.
- `src/components/onboarding`: first-run interest selection with custom category input.
- `src/components/articles`: summary stats, article cards, today's/backlog lists, and the impact-ranked headlines briefing.
- `src/components/filters`: search, category, read-state, score, and time/relevance sorting controls.
- `src/components/sources`: RSS feed creation and source enable/disable management.
- `src/components/llm`: LLM endpoint, model, and API key configuration UI for the future backend parser.

## Article Views

- `Today's Articles`: current-day parsed stories with search, category, read-state, impact, relevance, and sorting controls.
- `Backlog`: older articles with the same filtering tools for catching up on missed context.
- `Headlines`: the top tab, focused on an AI-style briefing summary of today's highest-impact articles with linked source references below.

## Backend Handoff

`newsApi.saveLlmConfig` currently stores a masked key preview in mock state. When the backend exists, replace that method with a secure server call that stores the raw API key in backend-managed secret storage and only returns non-secret metadata to the browser.

## Supabase Auth Handoff

The app currently uses a local mock session so the login flow works without a Supabase project. To wire Supabase in later:

1. Install `@supabase/supabase-js`.
2. Fill `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from `.env.example`.
3. Replace `authApi.getSession`, `authApi.signInWithPassword`, and `authApi.signOut` with `supabase.auth.getSession`, `supabase.auth.signInWithPassword`, and `supabase.auth.signOut`.
4. Pass the Supabase access token to backend or Edge Function calls that fetch user-scoped feeds, stories, and LLM settings.

## User Interest Handoff

New users must choose at least five interests before the app loads. They can also add an optional freeform summary describing what they care about news-wise, which should be sent to the backend as extra LLM relevance-scoring context. `preferencesApi` currently stores those choices in local mock storage by user id. In Supabase, this can become a `user_preferences` or `user_interests` table keyed by `auth.uid()`, with RLS allowing each user to read and update only their own categories and summary.

## Commands

```bash
npm install
npm run dev
npm run build
```

The dev server runs on Vite. This project pins Vite 5 so it works with Node 18.

# Signal Desk Backend

Python backend skeleton for ingesting RSS feeds, crawling article pages, calling a user's LLM provider, parsing/scoring stories, and generating daily headline briefings.

## What is scaffolded

- FastAPI app with health, ingestion, briefing, and LLM credential endpoints.
- Supabase repository writes for feed sources, parsed articles, daily briefings, and encrypted LLM credentials.
- CORS configuration for the frontend to call the encrypted credential endpoint.
- RSS fetching with timeout and feed-entry normalization.
- Article crawling through Crawl4AI, using fitted markdown for LLM parsing.
- Duplicate article filtering before LLM parsing so repeat RSS links do not spend model tokens.
- OpenAI-compatible LLM client using a user-provided base URL, API key, and model.
- Structured LLM parsing for categories, scores, tags, summary, and rationale.
- Daily briefing generation from top articles.
- Secret encryption helper for storing user LLM keys server-side.

## Important missing production pieces

- Supabase migrations, table definitions, RLS policies, and indexes.
- A scheduler/queue for periodic feed polling instead of request-bound ingestion.
- Canonical URL hashing, duplicate detection, retry/backoff, and dead-letter logging.
- Per-user provider quotas, concurrency limits, and source-level rate limits.
- Robots.txt policy, crawler allow/deny lists, and stronger content sanitation.
- Prompt versioning and output audit trails.
- Real auth middleware that verifies Supabase JWTs before user-scoped operations.
- Integration tests using RSS, HTML, and LLM fixtures.

## Local setup

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
crawl4ai-setup
cp .env.example .env
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
uvicorn signal_desk.main:app --reload
```

Put the generated Fernet value in `LLM_CREDENTIAL_ENCRYPTION_KEY` before calling `POST /llm/credentials`. Your existing `.env` can be used locally, but do not commit it. If the secret key has been shared or committed anywhere, rotate it in Supabase.

## API shape

- `GET /health` confirms configuration is loaded.
- `POST /feeds/ingest` upserts the feed source, fetches one feed, pulls article links from RSS entries, skips duplicates before LLM parsing, crawls article pages with Crawl4AI fitted markdown, parses articles with the supplied LLM config, saves parsed articles, and returns an ingest summary.
- `POST /feeds/sync` loads a user's enabled Supabase feed sources, decrypts the stored LLM credential server-side, runs ingestion for each source, and returns aggregate sync counts.
- `POST /headlines/sync` runs feed sync first, then generates and stores the daily briefing from the latest parsed articles.
- `POST /briefings/daily` generates and upserts a briefing from already-parsed articles passed in the request body.
- `POST /llm/credentials` encrypts and upserts a user's LLM provider config, returning only a masked key preview.

The current API accepts explicit user/feed/LLM payloads so the pipeline is testable before auth and database persistence are finished.

## Supabase RPCs

Frontend-facing data reads and writes live in Supabase RPCs, not Python routes. Run [supabase/rpcs.sql](supabase/rpcs.sql) in the Supabase SQL editor after the base tables exist. The frontend calls those functions through `supabase.rpc(...)` for articles, sources, preferences, and LLM config metadata.

Raw LLM API key storage still goes through `POST /llm/credentials` so the Python backend can encrypt the key before Supabase stores it. The frontend never receives a decrypted key.

## Hints for AI coders

1. Whenever using a venv, use `backend/.venv` instead of creating a new one.
2. Run `npm` related commands in `frontend/`.