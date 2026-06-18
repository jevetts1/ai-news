# Signal Desk Frontend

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