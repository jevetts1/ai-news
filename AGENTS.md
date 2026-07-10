# AGENTS.md

## Workspace layout

```text
frontend/   React 18 + TypeScript + Vite
backend/    FastAPI + Python 3.11+ (src/ layout, package: signal_desk)
```

Commands must run from the correct directory. Run `npm` in `frontend/`, run `python`/`pytest`/`ruff`/`uvicorn` in `backend/` (or with `workdir`).

## Commands

### Backend (`backend/`)

```bash
source .venv/bin/activate                    # use backend/.venv, do not create a new one
pip install -e ".[dev]"                      # install package + dev deps
crawl4ai-setup                               # REQUIRED after pip install
uvicorn signal_desk.main:app --reload        # API dev server (port 8000)
python -m signal_desk.worker                 # background sync worker
pytest                                       # run all tests
ruff check .                                 # lint
```

**Encryption key bootstrap** (run once, store in `.env` as `LLM_CREDENTIAL_ENCRYPTION_KEY`):

```bash
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

### Frontend (`frontend/`)

```bash
npm install
npm run dev            # Vite dev server (port 5173)
npm run build          # tsc type-check → Vite production build
npm test               # run Vitest once (vitest run)
npm run test:watch     # run Vitest in watch mode (vitest)
```

There is **no `npm run lint`** or **`typecheck`** script. The only way to type-check is `npm run build`.

## Architecture

### Backend

- **Package layout:** `src/signal_desk/` — imports are `signal_desk.*`
- **Two entrypoints:** the API (`signal_desk.main:app`) and the worker (`signal_desk.worker`). Both run from the same Docker image with different commands.
- **Async sync jobs:** Frontend calls `POST /feeds/sync/jobs` or `POST /headlines/sync/jobs`, then polls `GET /sync/jobs/{job_id}`. The worker claims and executes jobs. Sync is NOT request-bound.

### Frontend

- **Dual mode:** Works without a backend. `isSupabaseConfigured` gates whether data calls go to real Supabase RPCs or in-memory mock state in `newsApi.ts`.
- **Data flow:** Reads go directly to Supabase RPCs (`supabase.rpc(...)`). Writes involving encryption (LLM API keys) go through the Python backend (`POST /llm/credentials`).
- **View persistence:** Selected tab stored in `localStorage` key `signal-desk-view-state`.

## Conventions & gotchas

- **snake_case ↔ camelCase:** Python backend uses `snake_case`; TypeScript frontend uses `camelCase`. `newsApi.ts` contains normalization logic. When adding fields, handle both conventions on the frontend side.
- **Article text minimum:** `CrawledArticle` requires ≥200 characters of text. Shorter content triggers a validation error. Failed crawls fall back to RSS `raw_content` only if it also meets that threshold.
- **No pre-commit hooks, ESLint, or Prettier** anywhere in the repo. Only `ruff` (backend) and `tsc` (frontend, via build).
- **CI triggers are path-aware:** Changes in `backend/` skip frontend builds, and vice-versa.
- **Worker + API share the same Docker image** — same image, different start commands.

## Key reference files

- `README.md` — full setup instructions for both workspaces
- `backend/pyproject.toml` — Python deps, ruff config (line-length 100, rules: E,F,I,UP,B)
- `backend/supabase/schema.sql` — DB table definitions
- `backend/supabase/rpcs.sql` — Supabase RPC functions (frontend-facing data access)
