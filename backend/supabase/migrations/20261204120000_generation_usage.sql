-- What the cache and the warm queue are worth, in numbers the admin cost page
-- (web/app/admin/costs) can read.
--
-- `generation_log` counts model calls a request *may* make, written before the
-- call, with no tokens, no price and no record of a cache hit — so it can meter
-- spend but cannot say what the cache saved. This table is the other half: one
-- row per model call as it actually ended (tokens and the price OpenRouter
-- reports for it), and one row per request answered from `content_cache`.
--
-- No user id, no topic, no prompt: it is an operations ledger, not learning
-- data, so it holds nothing personal and outlives account deletion untouched.
-- RLS on with no policies — service role only, like `content_cache`.

create table public.generation_usage (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  -- The /api/generate kind ("consume", "exam", …). Model calls log the
  -- generator's label, normalized to its kind by the writer.
  kind text not null,
  -- The raw generator label ("consume-stream", "exam-topup"), for drill-down.
  label text,
  -- 'model' — a call that reached OpenRouter; 'hit' — answered from the cache
  -- by /api/generate; 'warm-hit' — answered by the /api/content batch read.
  source text not null check (source in ('model', 'hit', 'warm-hit')),
  model text,
  outcome text,
  prompt_tokens integer,
  completion_tokens integer,
  cached_tokens integer,
  -- What OpenRouter billed for the call, in USD, when it reported it.
  cost_usd numeric(12, 6),
  ms integer
);

create index generation_usage_created on public.generation_usage (created_at desc);

alter table public.generation_usage enable row level security;

-- Per-kind totals since a point in time — what the cost page renders. One
-- round trip; security definer so the page needs only the function grant.
create or replace function public.generation_usage_summary(since timestamptz)
returns table (
  kind text,
  model_calls bigint,
  hits bigint,
  warm_hits bigint,
  failures bigint,
  prompt_tokens bigint,
  completion_tokens bigint,
  cost_usd numeric,
  unpriced_calls bigint
)
language sql
security definer
set search_path = ''
stable
as $$
  select
    u.kind,
    count(*) filter (where u.source = 'model'),
    count(*) filter (where u.source = 'hit'),
    count(*) filter (where u.source = 'warm-hit'),
    count(*) filter (where u.source = 'model' and u.outcome is distinct from 'ok'),
    coalesce(sum(u.prompt_tokens), 0),
    coalesce(sum(u.completion_tokens), 0),
    coalesce(sum(u.cost_usd), 0),
    count(*) filter (where u.source = 'model' and u.cost_usd is null)
  from public.generation_usage u
  where u.created_at >= since
  group by u.kind
  order by coalesce(sum(u.cost_usd), 0) desc, u.kind;
$$;

-- Spend per UTC day since a point in time, for the trend line.
create or replace function public.generation_usage_daily(since timestamptz)
returns table (day date, model_calls bigint, hits bigint, cost_usd numeric)
language sql
security definer
set search_path = ''
stable
as $$
  select
    (u.created_at at time zone 'utc')::date,
    count(*) filter (where u.source = 'model'),
    count(*) filter (where u.source <> 'model'),
    coalesce(sum(u.cost_usd), 0)
  from public.generation_usage u
  where u.created_at >= since
  group by 1
  order by 1;
$$;

revoke all on function public.generation_usage_summary(timestamptz) from public, anon, authenticated;
revoke all on function public.generation_usage_daily(timestamptz) from public, anon, authenticated;
grant execute on function public.generation_usage_summary(timestamptz) to service_role;
grant execute on function public.generation_usage_daily(timestamptz) to service_role;
