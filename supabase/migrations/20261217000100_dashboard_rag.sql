-- Apply in the Supabase SQL Editor as project owner.
create schema if not exists extensions;
create extension if not exists vector with schema extensions;

-- Grant access explicitly to approved Supabase Auth users.
create schema if not exists app_private;
revoke all on schema app_private from public;
grant usage on schema app_private to authenticated;
create table if not exists app_private.dashboard_members (
  user_id uuid primary key references auth.users(id) on delete cascade
);
revoke all on app_private.dashboard_members from public, anon, authenticated;
create or replace function app_private.is_dashboard_member()
returns boolean language sql stable security definer
set search_path = '' as $$
  select exists(select 1 from app_private.dashboard_members where user_id = auth.uid());
$$;
revoke all on function app_private.is_dashboard_member() from public;
grant execute on function app_private.is_dashboard_member() to authenticated;
create or replace function public.availability_access()
returns boolean language sql stable security invoker
set search_path = '' as $$ select app_private.is_dashboard_member(); $$;
revoke all on function public.availability_access() from public, anon;
grant execute on function public.availability_access() to authenticated;

-- Existing imported table. Access is limited to approved users.
alter table public.availability_readings enable row level security;
drop policy if exists availability_authenticated_read on public.availability_readings;
create policy availability_authenticated_read on public.availability_readings
  for select to authenticated using (app_private.is_dashboard_member());
grant select on public.availability_readings to authenticated;
grant select on public.availability_readings to service_role;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime'
      and schemaname = 'public' and tablename = 'availability_readings') then
    alter publication supabase_realtime add table public.availability_readings;
  end if;
end $$;

create or replace function public.availability_bounds()
returns jsonb language sql stable security invoker
set search_path = public, extensions as $$
  select jsonb_build_object('first', min(observed_at), 'last', max(observed_at),
    'count', count(*)) from public.availability_readings;
$$;

create or replace function public.availability_dashboard(
  p_from timestamptz, p_to timestamptz, p_bucket text default 'hour'
) returns jsonb language plpgsql stable security invoker
set search_path = public, extensions as $$
declare result jsonb;
begin
  if p_from is null or p_to is null or p_from >= p_to
    or p_bucket not in ('minute','hour','day') then
    raise exception 'Invalid time range or bucket';
  end if;
  if (p_bucket = 'minute' and p_to - p_from > interval '24 hours')
    or (p_bucket = 'hour' and p_to - p_from > interval '90 days')
    or p_to - p_from > interval '10 years' then
    raise exception 'Time range too large for bucket';
  end if;
  with base as materialized (
    select observed_at, value from public.availability_readings
    where observed_at >= p_from and observed_at < p_to
  ), buckets as (
    select date_trunc(p_bucket, observed_at, 'UTC') as time,
      avg(value)::double precision as average, min(value) as minimum,
      max(value) as maximum, count(*) as samples
    from base group by 1
  ), stats as (
    select count(*) as samples, avg(value)::double precision as average,
      min(value) as minimum, max(value) as maximum from base
  )
  select jsonb_build_object(
    'stats', (select to_jsonb(stats) from stats),
    'latest', (select jsonb_build_object('time', observed_at, 'value', value)
      from base order by observed_at desc limit 1),
    'series', coalesce((select jsonb_agg(to_jsonb(buckets) order by time) from buckets), '[]'::jsonb)
  ) into result;
  return result;
end $$;

create table if not exists public.availability_documents (
  id text primary key,
  period_start timestamptz not null,
  content text not null,
  embedding extensions.vector(1536)
);
alter table public.availability_documents enable row level security;
drop policy if exists availability_documents_read on public.availability_documents;
create policy availability_documents_read on public.availability_documents
  for select to authenticated using (app_private.is_dashboard_member());
grant select on public.availability_documents to authenticated;
grant select, insert, update on public.availability_documents to service_role;
create index if not exists availability_documents_period_idx
  on public.availability_documents(period_start);
create index if not exists availability_documents_embedding_idx
  on public.availability_documents using hnsw (embedding extensions.vector_cosine_ops);

-- Run before indexing. Content changes invalidate the old embedding.
create or replace function public.refresh_availability_documents()
returns void language sql security invoker
set search_path = public, extensions as $$
  insert into public.availability_documents(id, period_start, content)
  select md5(plot_name || chr(31) || metric || chr(31) || extract(epoch from hour)::text),
    hour,
    format('Serie %s. Métrica %s. Hora UTC %s. Muestras %s. Promedio %s. Mínimo %s. Máximo %s.',
      plot_name, metric, to_char(hour at time zone 'UTC','YYYY-MM-DD HH24:MI'),
      count(*), round(avg(value),2), min(value), max(value))
  from (
    select plot_name, metric, value, date_trunc('hour', observed_at, 'UTC') as hour
    from public.availability_readings
  ) s group by plot_name, metric, hour
  on conflict (id) do update set content = excluded.content, period_start = excluded.period_start,
    embedding = case when availability_documents.content = excluded.content
      then availability_documents.embedding else null end;
$$;
revoke all on function public.refresh_availability_documents() from public, anon, authenticated;
grant execute on function public.refresh_availability_documents() to service_role;

create or replace function public.match_availability_documents(
  query_embedding extensions.vector(1536), match_count integer,
  p_from timestamptz, p_to timestamptz
) returns table(id text, period_start timestamptz, content text, similarity double precision)
language sql stable security invoker set search_path = public, extensions as $$
  select d.id, d.period_start, d.content, 1 - (d.embedding <=> query_embedding)
  from public.availability_documents d
  where d.embedding is not null and d.period_start + interval '1 hour' > p_from and d.period_start < p_to
  order by d.embedding <=> query_embedding limit least(greatest(match_count,1),20);
$$;
revoke all on function public.availability_bounds() from public, anon;
revoke all on function public.availability_dashboard(timestamptz,timestamptz,text) from public, anon;
revoke all on function public.match_availability_documents(extensions.vector,integer,timestamptz,timestamptz) from public, anon;
grant execute on function public.availability_bounds() to authenticated;
grant execute on function public.availability_dashboard(timestamptz,timestamptz,text) to authenticated;
grant execute on function public.match_availability_documents(extensions.vector,integer,timestamptz,timestamptz) to authenticated;
