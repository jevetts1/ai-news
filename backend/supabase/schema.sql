-- Starter schema for Signal Desk. Review before running in Supabase.
-- Assumes Supabase Auth user ids are stored as auth.users.id UUIDs.

create table if not exists public.feed_sources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text,
  feed_url text not null,
  category_hint text,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, feed_url)
);

create table if not exists public.user_interest_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  interests text[] not null default '{}',
  source_categories text[] not null default '{}',
  interest_summary text not null default '',
  completed_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_llm_credentials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider_label text not null default 'Custom provider',
  base_url text not null,
  model text not null,
  encrypted_api_key text not null,
  masked_api_key text not null,
  input_token_cost_per_million numeric(12, 6),
  output_token_cost_per_million numeric(12, 6),
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.llm_usage_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  llm_credential_id uuid references public.user_llm_credentials(id) on delete set null,
  provider_label text not null,
  base_url text not null,
  model text not null,
  operation text not null,
  prompt_tokens integer not null default 0,
  completion_tokens integer not null default 0,
  total_tokens integer not null default 0,
  latency_ms integer not null default 0,
  status_code integer,
  success boolean not null default true,
  error_message text,
  created_at timestamptz not null default now()
);

create table if not exists public.articles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  url text not null,
  title text not null,
  summary text not null,
  category text not null,
  source_id uuid references public.feed_sources(id) on delete set null,
  published_at timestamptz,
  is_read boolean not null default false,
  tags text[] not null default '{}',
  impact_score integer not null check (impact_score between 0 and 100),
  relevance_score integer not null check (relevance_score between 0 and 100),
  user_fit_score integer not null check (user_fit_score between 0 and 100),
  why_it_matters text not null,
  what_to_watch text not null,
  llm_model text not null,
  prompt_version text not null,
  raw_llm_output jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, url)
);

create table if not exists public.daily_briefings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  briefing_date date not null,
  briefing_category text not null default '',
  briefing_focus text not null default 'balanced',
  headline text not null,
  summary text not null,
  why_it_matters text not null,
  what_to_watch text not null,
  article_references jsonb not null default '[]'::jsonb,
  llm_model text not null,
  prompt_version text not null,
  created_at timestamptz not null default now(),
  unique (user_id, briefing_date, briefing_category, briefing_focus)
);

create table if not exists public.sync_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  mode text not null check (mode in ('articles', 'headlines')),
  status text not null default 'queued' check (status in ('queued', 'running', 'completed', 'failed', 'canceling', 'canceled')),
  phase text not null default 'queued',
  message text not null default 'Queued sync.',
  source text,
  current integer not null default 0,
  total integer not null default 1,
  request jsonb not null default '{}'::jsonb,
  result jsonb,
  error text,
  cancel_requested boolean not null default false,
  locked_by text,
  locked_at timestamptz,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.user_sync_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null default false,
  mode text not null default 'headlines' check (mode in ('articles', 'headlines')),
  frequency text not null default 'daily' check (frequency in ('hourly', 'every_6_hours', 'daily', 'weekdays', 'weekly')),
  preferred_time time not null default '08:00',
  timezone text not null default 'UTC',
  limit_per_source integer not null default 10 check (limit_per_source between 1 and 50),
  last_scheduled_at timestamptz,
  next_run_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists sync_jobs_claim_idx
  on public.sync_jobs (status, created_at)
  where status = 'queued';

create index if not exists sync_jobs_user_created_idx
  on public.sync_jobs (user_id, created_at desc);

create index if not exists user_sync_preferences_due_idx
  on public.user_sync_preferences (enabled, next_run_at)
  where enabled = true;

alter table public.feed_sources enable row level security;
alter table public.user_interest_profiles enable row level security;
alter table public.user_llm_credentials enable row level security;
alter table public.llm_usage_events enable row level security;
alter table public.articles enable row level security;
alter table public.daily_briefings enable row level security;
alter table public.sync_jobs enable row level security;
alter table public.user_sync_preferences enable row level security;

create policy "Users can manage their feed sources"
  on public.feed_sources for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can manage their interest profile"
  on public.user_interest_profiles for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can manage their LLM credentials"
  on public.user_llm_credentials for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can read their LLM usage"
  on public.llm_usage_events for select
  using (auth.uid() = user_id);

create policy "Users can read their articles"
  on public.articles for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can read their briefings"
  on public.daily_briefings for select
  using (auth.uid() = user_id);

create policy "Users can read their sync jobs"
  on public.sync_jobs for select
  using (auth.uid() = user_id);

create policy "Users can manage their sync preferences"
  on public.user_sync_preferences for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
