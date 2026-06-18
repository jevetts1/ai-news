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

Run the sync worker in a separate terminal when using the queued sync endpoints:

```bash
python -m signal_desk.worker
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

The queued sync worker also depends on the `sync_jobs` table and `claim_next_sync_job` RPC defined in [supabase/rpcs.sql](supabase/rpcs.sql). Apply that SQL before using `POST /feeds/sync/jobs` or `POST /headlines/sync/jobs`; those endpoints now queue work and return immediately, while `python -m signal_desk.worker` claims and processes queued jobs.

Raw LLM API key storage still goes through `POST /llm/credentials` so the Python backend can encrypt the key before Supabase stores it. The frontend never receives a decrypted key.
