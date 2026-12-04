-- A streamed call whose consumer stops reading once it has enough (the exam's
-- full paper, a judge's complete verdict) is aborted before OpenRouter's usage
-- chunk arrives, so its row landed with no tokens and no price, and the summary
-- counted it as a failure.
--
-- `generation_id` lets the cost page price those rows from OpenRouter's
-- generation record afterwards (web/lib/server/usageLog.ts `priceCutStreams`).
-- And 'abandoned' is a deliberate early stop, not a failure.

alter table public.generation_usage add column generation_id text;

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
    count(*) filter (
      where u.source = 'model' and u.outcome is distinct from 'ok'
        and u.outcome is distinct from 'abandoned'
    ),
    coalesce(sum(u.prompt_tokens), 0),
    coalesce(sum(u.completion_tokens), 0),
    coalesce(sum(u.cost_usd), 0),
    count(*) filter (where u.source = 'model' and u.cost_usd is null)
  from public.generation_usage u
  where u.created_at >= since
  group by u.kind
  order by coalesce(sum(u.cost_usd), 0) desc, u.kind;
$$;
