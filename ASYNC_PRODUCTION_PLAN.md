# Async Sync Pipeline And Production Plan

## Goal

Move feed syncing, crawling, LLM parsing, and briefing generation out of the request lifecycle and into durable background work. The API should create jobs quickly, workers should process them asynchronously, and the frontend should track progress from durable state.

## Target Shape

```text
Frontend
  -> API creates sync job
  -> Supabase stores durable job state
  -> Worker claims job and processes it
  -> Worker updates progress/results
  -> Frontend polls or subscribes to job progress
```

For the early POC, Supabase/Postgres can act as a lightweight durable queue. Compute comes from worker processes; Supabase coordinates job state, cancellation, locking, and progress.

## Recommended Stages

### Stage 1: Durable Parent Jobs

Use one durable `sync_jobs` row per user-triggered sync. A worker claims one job and manages concurrency internally.

Flow:

```text
1. API inserts sync_jobs row with status = queued.
2. API returns job_id immediately.
3. Worker claims queued job atomically.
4. Worker fetches all enabled RSS feeds concurrently.
5. Worker dedupes all RSS entries globally.
6. Worker processes article candidates concurrently with limits.
7. Worker updates sync_jobs progress as work completes.
8. Worker builds briefing if requested.
9. Worker marks job completed, failed, or canceled.
```

This is the best first production step because it adds durability and concurrency without introducing a full per-article job table yet.

#### Stage 1 Implementation Boundaries

Stage 1 should be implemented as durable parent-job orchestration with in-memory child work. This keeps the first implementation simple while preserving a clean path to Stage 2.

Stable pieces that should survive into Stage 2:

```text
sync_jobs table
API creates sync_jobs row
worker claims sync_jobs row
job status/progress/cancel/result live in durable storage
frontend reads job status by job_id
pipeline reports progress through a progress interface
article writes remain idempotent by user_id/url
```

Recommended internal boundaries:

```text
SyncJobRepository
  create_job
  claim_next_job
  update_progress
  mark_completed
  mark_failed
  request_cancel
  is_cancel_requested

SyncJobRunner
  run(job)

ArticleWorkPlanner
  fetch all enabled feeds
  normalize entries
  dedupe candidates
  return article candidates

ArticleProcessor
  process one article candidate:
    crawl or RSS fallback
    parse with LLM
    save parsed article
```

Stage 1 worker shape:

```text
worker claims one sync_jobs row
  -> ArticleWorkPlanner builds candidates
  -> worker sets total progress from candidate count
  -> worker runs ArticleProcessor concurrently with semaphores
  -> worker builds briefing if mode = headlines
  -> worker marks parent job complete
```

This allows one worker to process many articles concurrently inside a single parent job. Other workers can still process other parent jobs. If we later need multiple workers to help with the same large sync, Stage 2 replaces the in-memory child work list with durable `sync_job_items`.

Avoid baking in Stage 1 assumptions:

- Do not make the frontend depend on source-by-source sequential progress.
- Do not keep cancellation only as an in-memory flag.
- Do not store progress only in SSE/in-process memory.
- Do not tie progress math to sequential feed loops.
- Do not make article processing only work inside one giant sync function.
- Do not assume the API process is also the worker process.
- Do not require deterministic article processing order for correctness.

The main design goal is that Stage 2 is additive:

```text
Stage 1
  sync_jobs parent row
  in-memory article candidates inside one worker

Stage 2
  sync_jobs parent row
  sync_job_items durable child rows
  multiple workers claim child rows
```

### Stage 2: Durable Article Work Items

Add child work items when we need multiple workers to share individual article work from the same sync.

```text
sync_jobs
  parent job: articles/headlines sync

sync_job_items
  crawl_article item
  parse_article item
  build_briefing item
```

Flow:

```text
1. Parent job fetches/dedupes RSS.
2. Parent creates crawl_article items.
3. Workers claim crawl items.
4. Completed crawl item creates parse_article item.
5. Workers claim parse items.
6. Parent job aggregates item progress.
7. Briefing item runs after article work settles.
```

This enables stronger horizontal scaling, but it adds more queue complexity. It is probably not needed for the first few users.

Stage 2 should reuse the Stage 1 `ArticleWorkPlanner` and `ArticleProcessor`. The worker implementation changes from running an in-memory child work list to creating and claiming durable child work items, but the frontend and API should continue talking in terms of parent `sync_jobs`.

## Suggested Supabase Job Table

```text
sync_jobs
- id uuid primary key
- user_id text not null
- mode text not null -- articles | headlines
- status text not null -- queued | running | completed | failed | canceling | canceled
- phase text
- message text
- source text
- current integer default 0
- total integer default 1
- result jsonb
- error text
- cancel_requested boolean default false
- locked_by text
- locked_at timestamptz
- created_at timestamptz default now()
- started_at timestamptz
- finished_at timestamptz
- updated_at timestamptz default now()
```

Use an RPC with `FOR UPDATE SKIP LOCKED` to atomically claim queued jobs so multiple workers do not run the same job.

## Progress Model

After RSS fetch and dedupe, progress can become stable:

```text
total = new_article_count * 2 + final_units
```

Suggested increments:

```text
+1 after crawl succeeds or RSS fallback is selected
+1 after LLM parse and article save completes
+1 for loading briefing references, if needed
+1 for building/saving briefing, if needed
```

This trades source-by-source storytelling for faster concurrent processing and simpler progress accounting. Progress events can still include `source`, `phase`, and `message` for interpretability.

## Concurrency Knobs

Keep separate limits for different bottlenecks:

```text
RSS fetch concurrency: 5-10
crawl concurrency: 2-5
LLM parse concurrency: 1-3
worker replicas: start with 1
jobs per worker: start with 1
```

Crawling is limited by CPU, RAM, Chromium, target-site behavior, and timeouts. LLM parsing is limited by provider rate limits, latency, and cost.

## Cancellation

Cancellation should be durable:

```text
Frontend cancel
  -> API sets sync_jobs.cancel_requested = true and status = canceling
  -> Worker checks cancel_requested between feed/article/LLM steps
  -> Worker marks job canceled and stops
```

This allows any API instance to handle the cancel request and any worker to observe it.

## Duplicate Safety

Before creating article work:

```text
1. Normalize RSS entry URLs.
2. Dedupe duplicate RSS links.
3. Ask Supabase which URLs already exist for the user.
4. Drop known articles before crawling/parsing.
```

With concurrent crawling, canonical URLs can still collide after crawl. For Stage 1, use an in-job async lock around post-crawl canonical dedupe and keep the existing database upsert as the final guard. Occasional duplicate crawl work is acceptable for a POC; avoid duplicate LLM parsing where practical.

## Deployment Mapping

Cheap POC:

```text
Frontend: Cloudflare Pages / Netlify
API: VPS Docker container
Worker: same VPS, separate Docker container
Queue/state: Supabase sync_jobs table
```

Azure production path:

```text
Frontend: Azure Static Web Apps
API: Azure Container Apps
Worker: Azure Container Apps worker or Container Apps Job
Queue/state: Supabase sync_jobs table first, Azure Queue or Service Bus later if needed
```

## When To Move Beyond Supabase Queue

Supabase-backed jobs should be maintainable for a few users. Move to Redis, Azure Queue, Service Bus, or another dedicated queue when we need:

- many concurrent users syncing at once
- high-frequency tiny work items
- advanced retries and dead-letter queues
- heavy worker autoscaling
- stronger queue observability
- multiple workers sharing many article-level jobs continuously

## Near-Term Implementation Checklist

1. Add `sync_jobs` schema and claim/cancel/update RPCs.
2. Add repository methods for creating, claiming, updating, canceling, and reading jobs.
3. Change API sync endpoints to insert queued jobs and return `job_id` immediately.
4. Add a worker entrypoint such as `python -m signal_desk.worker`.
5. Move feed sync execution into the worker.
6. Fetch all RSS feeds concurrently, then dedupe globally.
7. Process article candidates concurrently with semaphores.
8. Update progress by completed work units.
9. Change frontend progress tracking to poll durable job status.
10. Keep SSE or Supabase Realtime as optional later improvements.
