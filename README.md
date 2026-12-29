# Signal Desk

A personal news reader. It collects stories from the RSS feeds you choose, has an LLM summarise and score each one, and writes a daily brief of the most important.

- Scores each story for impact and for relevance to your interests
- Search, filters, read state and a backlog
- Daily briefs, by impact, relevance or category
- Works with any OpenAI-compatible model, using your own API key

## How it works

| Part | Built with | Does |
|---|---|---|
| `frontend/` | React, TypeScript, Vite | The app |
| `backend/` API | FastAPI | Starts syncs, encrypts and stores LLM keys |
| `backend/` worker | Python, Crawl4AI | Fetches feeds, crawls articles, calls the LLM |
| `backend/supabase/` | Postgres on Supabase | Tables, access rules and the queries the app calls |

## Try it with sample data

The app runs on built-in sample stories when Supabase isn't set up. Use Node 20.

```sh
cd frontend
npm install
npm run dev
```

## Run everything

You need Python 3.11+ and a Supabase project.

1. Run `backend/supabase/schema.sql`, then `rpcs.sql`, in the Supabase SQL editor.
2. Copy `backend/.env.example` and `frontend/.env.example` to `.env` in the same folders and fill them in. This prints a value for `LLM_CREDENTIAL_ENCRYPTION_KEY`:
   ```sh
   python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
   ```
3. Install the backend:
   ```sh
   cd backend
   python -m venv .venv
   source .venv/bin/activate
   pip install -e ".[dev]"
   crawl4ai-setup
   ```
4. From the repo root, run `./start.sh`.

## Tests

```sh
cd frontend && npm test
cd backend && pytest
```

## Known gaps

- The API trusts the user ID in each request and doesn't check who is calling. Add authentication before hosting it.
- It isn't hosted at the moment. [AZURE_DEPLOYMENT.md](AZURE_DEPLOYMENT.md) covers Azure Container Apps.

[TODO.md](TODO.md) lists planned work.
