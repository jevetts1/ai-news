-- Signal Desk frontend RPCs. Paste/run this in the Supabase SQL editor after the tables exist.
-- These functions rely on Supabase Auth; the frontend user must be signed in.

create table if not exists public.user_interest_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  interests text[] not null default '{}',
  source_categories text[] not null default '{}',
  interest_summary text not null default '',
  completed_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_interest_profiles enable row level security;

drop policy if exists "Users can manage their interest profile" on public.user_interest_profiles;
create policy "Users can manage their interest profile"
  on public.user_interest_profiles for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

alter table public.articles add column if not exists source_id uuid references public.feed_sources(id) on delete set null;
alter table public.articles add column if not exists published_at timestamptz;
alter table public.articles add column if not exists is_read boolean not null default false;
alter table public.user_interest_profiles add column if not exists source_categories text[] not null default '{}';
alter table public.daily_briefings add column if not exists article_references jsonb not null default '[]'::jsonb;
alter table public.daily_briefings add column if not exists briefing_category text not null default '';
alter table public.daily_briefings add column if not exists briefing_focus text not null default 'balanced';
alter table public.user_llm_credentials add column if not exists is_active boolean not null default false;
alter table public.user_llm_credentials add column if not exists input_token_cost_per_million numeric(12, 6);
alter table public.user_llm_credentials add column if not exists output_token_cost_per_million numeric(12, 6);
alter table public.user_llm_credentials drop constraint if exists user_llm_credentials_user_id_provider_label_key;
alter table public.daily_briefings drop constraint if exists daily_briefings_user_id_briefing_date_key;
alter table public.daily_briefings drop constraint if exists daily_briefings_user_id_briefing_date_briefing_category_key;
alter table public.daily_briefings drop constraint if exists daily_briefings_user_id_briefing_date_briefing_category_briefing_focus_key;
alter table public.daily_briefings add constraint daily_briefings_user_id_briefing_date_briefing_category_briefing_focus_key
  unique (user_id, briefing_date, briefing_category, briefing_focus);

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

create index if not exists user_sync_preferences_due_idx
  on public.user_sync_preferences (enabled, next_run_at)
  where enabled = true;

alter table public.user_sync_preferences enable row level security;

drop policy if exists "Users can manage their sync preferences" on public.user_sync_preferences;
create policy "Users can manage their sync preferences"
  on public.user_sync_preferences for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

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

create index if not exists sync_jobs_claim_idx
  on public.sync_jobs (status, created_at)
  where status = 'queued';

create index if not exists sync_jobs_user_created_idx
  on public.sync_jobs (user_id, created_at desc);

alter table public.sync_jobs enable row level security;

drop policy if exists "Users can read their sync jobs" on public.sync_jobs;
create policy "Users can read their sync jobs"
  on public.sync_jobs for select
  using (auth.uid() = user_id);

create or replace function public.claim_next_sync_job(p_worker_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  claimed public.sync_jobs;
begin
  update public.sync_jobs job
  set
    status = 'running',
    phase = 'starting',
    message = 'Starting sync.',
    locked_by = p_worker_id,
    locked_at = now(),
    started_at = coalesce(job.started_at, now()),
    updated_at = now()
  where job.id = (
    select queued.id
    from public.sync_jobs queued
    where queued.status = 'queued'
      and not queued.cancel_requested
    order by queued.created_at asc
    for update skip locked
    limit 1
  )
  returning * into claimed;

  if claimed.id is null then
    return null;
  end if;

  return to_jsonb(claimed);
end;
$$;

with ranked_credentials as (
  select
    id,
    row_number() over (partition by user_id order by updated_at desc) as rank
  from public.user_llm_credentials credential
  where not exists (
    select 1
    from public.user_llm_credentials active_credential
    where active_credential.user_id = credential.user_id
      and active_credential.is_active
  )
)
update public.user_llm_credentials credential
set is_active = true
from ranked_credentials ranked
where credential.id = ranked.id
  and ranked.rank = 1;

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

alter table public.llm_usage_events add column if not exists llm_credential_id uuid;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'llm_usage_events_llm_credential_id_fkey'
      and conrelid = 'public.llm_usage_events'::regclass
  ) then
    alter table public.llm_usage_events
      add constraint llm_usage_events_llm_credential_id_fkey
      foreign key (llm_credential_id)
      references public.user_llm_credentials(id)
      on delete set null;
  end if;
end $$;

alter table public.llm_usage_events enable row level security;

drop policy if exists "Users can manage their feed sources" on public.feed_sources;
create policy "Users can manage their feed sources"
  on public.feed_sources for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can manage their articles" on public.articles;
drop policy if exists "Users can read their articles" on public.articles;
create policy "Users can manage their articles"
  on public.articles for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can manage their LLM credentials" on public.user_llm_credentials;
create policy "Users can manage their LLM credentials"
  on public.user_llm_credentials for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can read their LLM usage" on public.llm_usage_events;
create policy "Users can read their LLM usage"
  on public.llm_usage_events for select
  using (auth.uid() = user_id);

create or replace function public.get_interest_profile()
returns jsonb
language sql
stable
set search_path = public
as $$
  select coalesce(
    (
      select jsonb_build_object(
        'userId', user_id,
        'interests', interests,
        'sourceCategories', source_categories,
        'interestSummary', interest_summary,
        'completedAt', completed_at,
        'updatedAt', updated_at
      )
      from public.user_interest_profiles
      where user_id = auth.uid()
    ),
    'null'::jsonb
  );
$$;

create or replace function public.get_sync_preferences()
returns jsonb
language sql
stable
set search_path = public
as $$
  select coalesce(
    (
      select jsonb_build_object(
        'automaticSyncEnabled', enabled,
        'syncMode', mode,
        'syncFrequency', frequency,
        'syncTime', to_char(preferred_time, 'HH24:MI'),
        'timezone', timezone,
        'limitPerSource', limit_per_source,
        'lastAutomaticSyncAt', last_scheduled_at,
        'nextRunAt', next_run_at,
        'updatedAt', updated_at
      )
      from public.user_sync_preferences
      where user_id = auth.uid()
    ),
    jsonb_build_object(
      'automaticSyncEnabled', false,
      'syncMode', 'headlines',
      'syncFrequency', 'daily',
      'syncTime', '08:00',
      'timezone', 'UTC',
      'limitPerSource', 10,
      'lastAutomaticSyncAt', null,
      'nextRunAt', null,
      'updatedAt', null
    )
  );
$$;

create or replace function public.save_sync_preferences(
  p_enabled boolean,
  p_mode text default 'headlines',
  p_frequency text default 'daily',
  p_sync_time text default '08:00',
  p_timezone text default 'UTC',
  p_limit_per_source integer default 10
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  saved public.user_sync_preferences;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;

  insert into public.user_sync_preferences (
    user_id,
    enabled,
    mode,
    frequency,
    preferred_time,
    timezone,
    limit_per_source,
    next_run_at
  )
  values (
    auth.uid(),
    coalesce(p_enabled, false),
    coalesce(nullif(p_mode, ''), 'headlines'),
    coalesce(nullif(p_frequency, ''), 'daily'),
    coalesce(nullif(p_sync_time, ''), '08:00')::time,
    coalesce(nullif(trim(p_timezone), ''), 'UTC'),
    least(greatest(coalesce(p_limit_per_source, 10), 1), 50),
    null
  )
  on conflict (user_id) do update set
    enabled = excluded.enabled,
    mode = excluded.mode,
    frequency = excluded.frequency,
    preferred_time = excluded.preferred_time,
    timezone = excluded.timezone,
    limit_per_source = excluded.limit_per_source,
    next_run_at = null,
    updated_at = now()
  returning * into saved;

  return jsonb_build_object(
    'automaticSyncEnabled', saved.enabled,
    'syncMode', saved.mode,
    'syncFrequency', saved.frequency,
    'syncTime', to_char(saved.preferred_time, 'HH24:MI'),
    'timezone', saved.timezone,
    'limitPerSource', saved.limit_per_source,
    'lastAutomaticSyncAt', saved.last_scheduled_at,
    'nextRunAt', saved.next_run_at,
    'updatedAt', saved.updated_at
  );
end;
$$;

drop function if exists public.save_interest_profile(text[], text);

create or replace function public.save_interest_profile(
  p_interests text[],
  p_source_categories text[] default '{}',
  p_interest_summary text default ''
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  saved public.user_interest_profiles;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;

  insert into public.user_interest_profiles (user_id, interests, source_categories, interest_summary)
  values (auth.uid(), p_interests, coalesce(p_source_categories, '{}'), coalesce(p_interest_summary, ''))
  on conflict (user_id) do update set
    interests = excluded.interests,
    source_categories = excluded.source_categories,
    interest_summary = excluded.interest_summary,
    updated_at = now()
  returning * into saved;

  return jsonb_build_object(
    'userId', saved.user_id,
    'interests', saved.interests,
    'sourceCategories', saved.source_categories,
    'interestSummary', saved.interest_summary,
    'completedAt', saved.completed_at,
    'updatedAt', saved.updated_at
  );
end;
$$;

create or replace function public.list_feed_sources()
returns jsonb
language sql
stable
set search_path = public
as $$
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', source.id,
      'name', coalesce(source.title, source.feed_url),
      'url', source.feed_url,
      'categoryHint', source.category_hint,
      'enabled', source.enabled,
      'lastSyncedAt', sync_stats.last_synced_at,
      'storyCount', coalesce(stats.story_count, 0),
      'averageRelevance', coalesce(stats.average_relevance, 0)
    ) order by source.created_at desc
  ), '[]'::jsonb)
  from public.feed_sources source
  left join lateral (
    select
      count(*)::int as story_count,
      round(avg(article.relevance_score))::int as average_relevance
    from public.articles article
    where article.user_id = auth.uid()
      and article.source_id = source.id
  ) stats on true
  left join lateral (
    select max(job.finished_at) as last_synced_at
    from public.sync_jobs job
    where job.user_id = auth.uid()
      and job.status = 'completed'
      and job.finished_at is not null
      and job.created_at >= source.created_at
      and coalesce((job.request->>'briefing_only')::boolean, false) = false
      and coalesce(
        nullif(job.result->>'source_count', '')::int,
        nullif(job.result->'feed_sync'->>'source_count', '')::int,
        0
      ) > 0
      and (
        job.request->>'source_id' is null
        or job.request->>'source_id' = source.id::text
      )
  ) sync_stats on true
  where source.user_id = auth.uid();
$$;

create or replace function public.upsert_feed_source(
  p_title text,
  p_feed_url text,
  p_category_hint text,
  p_enabled boolean default true
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  saved public.feed_sources;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;

  insert into public.feed_sources (user_id, title, feed_url, category_hint, enabled)
  values (auth.uid(), p_title, p_feed_url, p_category_hint, coalesce(p_enabled, true))
  on conflict (user_id, feed_url) do update set
    title = excluded.title,
    category_hint = excluded.category_hint,
    enabled = excluded.enabled,
    updated_at = now()
  returning * into saved;

  return jsonb_build_object(
    'id', saved.id,
    'name', coalesce(saved.title, saved.feed_url),
    'url', saved.feed_url,
    'categoryHint', saved.category_hint,
    'enabled', saved.enabled,
    'lastSyncedAt', null,
    'storyCount', 0,
    'averageRelevance', 0
  );
end;
$$;

create or replace function public.set_feed_source_enabled(
  p_source_id uuid,
  p_enabled boolean
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
begin
  update public.feed_sources
  set enabled = p_enabled, updated_at = now()
  where id = p_source_id and user_id = auth.uid();

  return public.list_feed_sources();
end;
$$;

create or replace function public.update_feed_source_category(
  p_source_id uuid,
  p_category_hint text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
begin
  update public.feed_sources
  set category_hint = nullif(trim(coalesce(p_category_hint, '')), ''), updated_at = now()
  where id = p_source_id and user_id = auth.uid();

  return public.list_feed_sources();
end;
$$;

create or replace function public.update_feed_source(
  p_source_id uuid,
  p_title text,
  p_feed_url text,
  p_category_hint text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
begin
  update public.feed_sources
  set
    title = nullif(trim(coalesce(p_title, '')), ''),
    feed_url = trim(p_feed_url),
    category_hint = nullif(trim(coalesce(p_category_hint, '')), ''),
    updated_at = now()
  where id = p_source_id and user_id = auth.uid();

  return public.list_feed_sources();
end;
$$;

create or replace function public.delete_feed_source(
  p_source_id uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
begin
  delete from public.feed_sources
  where id = p_source_id and user_id = auth.uid();

  return public.list_feed_sources();
end;
$$;

create or replace function public.list_articles()
returns jsonb
language sql
stable
set search_path = public
as $$
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', article.id,
      'title', article.title,
      'summary', article.summary,
      'sourceId', coalesce(article.source_id::text, ''),
      'sourceName', coalesce(source.title, 'Unknown source'),
      'sourceUrl', coalesce(source.feed_url, ''),
      'sourceCategory', coalesce(source.category_hint, ''),
      'publishedAt', coalesce(article.published_at, article.created_at),
      'themes', array[article.category],
      'score', jsonb_build_object(
        'impact', article.impact_score,
        'relevance', article.relevance_score,
        'novelty', 50,
        'confidence', 80
      ),
      'scoreInputs', article.raw_llm_output->'score_inputs',
      'scoreReasoning', article.raw_llm_output->'score_reasoning',
      'readingMinutes', greatest(1, ceil(length(article.summary) / 900.0)::int),
      'url', article.url,
      'isRead', article.is_read,
      'tags', article.tags
    ) order by coalesce(article.published_at, article.created_at) desc
  ), '[]'::jsonb)
  from public.articles article
  left join public.feed_sources source on source.id = article.source_id
  where article.user_id = auth.uid();
$$;

create or replace function public.mark_article_read(
  p_article_id uuid,
  p_is_read boolean
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
begin
  update public.articles
  set is_read = p_is_read, updated_at = now()
  where id = p_article_id and user_id = auth.uid();

  return public.list_articles();
end;
$$;

create or replace function public.get_llm_provider_config(
  p_provider_label text default null
)
returns jsonb
language sql
stable
set search_path = public
as $$
  select coalesce(
    (
      select jsonb_build_object(
        'id', credential.id,
        'providerLabel', credential.provider_label,
        'baseUrl', credential.base_url,
        'modelName', credential.model,
        'apiKeyPreview', credential.masked_api_key,
        'inputTokenCostPerMillion', credential.input_token_cost_per_million,
        'outputTokenCostPerMillion', credential.output_token_cost_per_million,
        'isActive', credential.is_active,
        'status', 'configured',
        'updatedAt', credential.updated_at,
        'stats', jsonb_build_object(
          'totalRequests', coalesce(stats.total_requests, 0),
          'successfulRequests', coalesce(stats.successful_requests, 0),
          'failedRequests', coalesce(stats.failed_requests, 0),
          'inputTokens', coalesce(stats.input_tokens, 0),
          'outputTokens', coalesce(stats.output_tokens, 0),
          'totalTokens', coalesce(stats.total_tokens, 0),
          'averageLatencyMs', coalesce(stats.average_latency_ms, 0),
          'lastUsedAt', stats.last_used_at,
          'firstUsedAt', stats.first_used_at,
          'activeUsageDays', coalesce(stats.active_usage_days, 0),
          'articleParseRequests', coalesce(stats.article_parse_requests, 0),
          'briefingRequests', coalesce(stats.briefing_requests, 0)
        )
      )
      from public.user_llm_credentials credential
      left join lateral (
        select
          count(*)::int as total_requests,
          count(*) filter (where event.success)::int as successful_requests,
          count(*) filter (where not event.success)::int as failed_requests,
          coalesce(sum(event.prompt_tokens), 0)::int as input_tokens,
          coalesce(sum(event.completion_tokens), 0)::int as output_tokens,
          coalesce(sum(nullif(event.total_tokens, 0)), sum(event.prompt_tokens + event.completion_tokens), 0)::int as total_tokens,
          coalesce(round(avg(event.latency_ms)), 0)::int as average_latency_ms,
          max(event.created_at) as last_used_at,
          min(event.created_at) as first_used_at,
          count(distinct date(event.created_at))::int as active_usage_days,
          count(*) filter (where event.operation = 'article_parse')::int as article_parse_requests,
          count(*) filter (where event.operation = 'daily_briefing')::int as briefing_requests
        from public.llm_usage_events event
        where event.user_id = auth.uid()
          and (
            event.llm_credential_id = credential.id
            or (
              event.llm_credential_id is null
              and (
                event.provider_label = credential.provider_label
                or (event.base_url = credential.base_url and event.model = credential.model)
              )
            )
          )
      ) stats on true
      where credential.user_id = auth.uid()
        and (credential.provider_label = p_provider_label or (p_provider_label is null and credential.is_active))
      order by credential.updated_at desc
      limit 1
    ),
    jsonb_build_object(
      'id', '',
      'providerLabel', 'Custom provider',
      'baseUrl', '',
      'modelName', '',
      'apiKeyPreview', '',
      'inputTokenCostPerMillion', null,
      'outputTokenCostPerMillion', null,
      'isActive', false,
      'status', 'not_configured',
      'updatedAt', null,
      'stats', jsonb_build_object(
        'totalRequests', 0,
        'successfulRequests', 0,
        'failedRequests', 0,
        'inputTokens', 0,
        'outputTokens', 0,
        'totalTokens', 0,
        'averageLatencyMs', 0,
        'lastUsedAt', null,
        'firstUsedAt', null,
        'activeUsageDays', 0,
        'articleParseRequests', 0,
        'briefingRequests', 0
      )
    )
  );
$$;

create or replace function public.list_llm_provider_configs()
returns jsonb
language sql
stable
set search_path = public
as $$
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', credential.id,
      'providerLabel', credential.provider_label,
      'baseUrl', credential.base_url,
      'modelName', credential.model,
      'apiKeyPreview', credential.masked_api_key,
      'inputTokenCostPerMillion', credential.input_token_cost_per_million,
      'outputTokenCostPerMillion', credential.output_token_cost_per_million,
      'isActive', credential.is_active,
      'status', 'configured',
      'updatedAt', credential.updated_at,
      'stats', jsonb_build_object(
        'totalRequests', coalesce(stats.total_requests, 0),
        'successfulRequests', coalesce(stats.successful_requests, 0),
        'failedRequests', coalesce(stats.failed_requests, 0),
        'inputTokens', coalesce(stats.input_tokens, 0),
        'outputTokens', coalesce(stats.output_tokens, 0),
        'totalTokens', coalesce(stats.total_tokens, 0),
        'averageLatencyMs', coalesce(stats.average_latency_ms, 0),
        'lastUsedAt', stats.last_used_at,
        'firstUsedAt', stats.first_used_at,
        'activeUsageDays', coalesce(stats.active_usage_days, 0),
        'articleParseRequests', coalesce(stats.article_parse_requests, 0),
        'briefingRequests', coalesce(stats.briefing_requests, 0)
      )
    ) order by credential.created_at desc
  ), '[]'::jsonb)
  from public.user_llm_credentials credential
  left join lateral (
    select
      count(*)::int as total_requests,
      count(*) filter (where event.success)::int as successful_requests,
      count(*) filter (where not event.success)::int as failed_requests,
      coalesce(sum(event.prompt_tokens), 0)::int as input_tokens,
      coalesce(sum(event.completion_tokens), 0)::int as output_tokens,
      coalesce(sum(nullif(event.total_tokens, 0)), sum(event.prompt_tokens + event.completion_tokens), 0)::int as total_tokens,
      coalesce(round(avg(event.latency_ms)), 0)::int as average_latency_ms,
      max(event.created_at) as last_used_at,
      min(event.created_at) as first_used_at,
      count(distinct date(event.created_at))::int as active_usage_days,
      count(*) filter (where event.operation = 'article_parse')::int as article_parse_requests,
      count(*) filter (where event.operation = 'daily_briefing')::int as briefing_requests
    from public.llm_usage_events event
    where event.user_id = auth.uid()
      and (
        event.llm_credential_id = credential.id
        or (
          event.llm_credential_id is null
          and (
            event.provider_label = credential.provider_label
            or (event.base_url = credential.base_url and event.model = credential.model)
          )
        )
      )
  ) stats on true
  where credential.user_id = auth.uid();
$$;

drop function if exists public.set_active_llm_provider(text);

create or replace function public.set_active_llm_provider(
  p_credential_id uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;

  update public.user_llm_credentials
  set is_active = false
  where user_id = auth.uid();

  update public.user_llm_credentials
  set is_active = true
  where user_id = auth.uid() and id = p_credential_id;

  return public.list_llm_provider_configs();
end;
$$;

drop function if exists public.update_llm_provider(uuid, text, text, text);

create or replace function public.update_llm_provider(
  p_credential_id uuid,
  p_provider_label text,
  p_base_url text,
  p_model text,
  p_input_token_cost_per_million numeric default null,
  p_output_token_cost_per_million numeric default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;

  update public.user_llm_credentials
  set
    provider_label = nullif(trim(coalesce(p_provider_label, '')), ''),
    base_url = trim(p_base_url),
    model = trim(p_model),
    input_token_cost_per_million = p_input_token_cost_per_million,
    output_token_cost_per_million = p_output_token_cost_per_million,
    updated_at = now()
  where user_id = auth.uid() and id = p_credential_id;

  return public.list_llm_provider_configs();
end;
$$;

create or replace function public.delete_llm_provider(
  p_credential_id uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  deleted_was_active boolean;
  replacement_id uuid;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;

  select is_active into deleted_was_active
  from public.user_llm_credentials
  where user_id = auth.uid() and id = p_credential_id;

  delete from public.user_llm_credentials
  where user_id = auth.uid() and id = p_credential_id;

  if coalesce(deleted_was_active, false) then
    select id into replacement_id
    from public.user_llm_credentials
    where user_id = auth.uid()
    order by updated_at desc
    limit 1;

    if replacement_id is not null then
      update public.user_llm_credentials
      set is_active = true
      where user_id = auth.uid() and id = replacement_id;
    end if;
  end if;

  return public.list_llm_provider_configs();
end;
$$;

create or replace function public.get_daily_briefing(
  p_briefing_date date default current_date,
  p_briefing_category text default '',
  p_briefing_focus text default 'impact'
)
returns jsonb
language sql
stable
set search_path = public
as $$
  select coalesce(
    (
      select jsonb_build_object(
        'date', briefing_date,
        'category', briefing_category,
        'briefingFocus', briefing_focus,
        'headline', headline,
        'summary', summary,
        'whyItMatters', why_it_matters,
        'whatToWatch', what_to_watch,
        'articleReferences', article_references,
        'llmModel', llm_model,
        'promptVersion', prompt_version
      )
      from public.daily_briefings
      where user_id = auth.uid()
        and briefing_date = p_briefing_date
        and briefing_category = coalesce(nullif(trim(p_briefing_category), ''), '')
        and briefing_focus = p_briefing_focus
    ),
    'null'::jsonb
  );
$$;
