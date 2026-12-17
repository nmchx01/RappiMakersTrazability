-- Read-only analytical functions for the three dashboard tabs.
create index if not exists availability_readings_time_idx on public.availability_readings(observed_at);

create or replace function public.availability_exploration(p_from timestamptz, p_to timestamptz)
returns jsonb language plpgsql stable security invoker
set search_path = public, extensions as $$
declare result jsonb;
begin
  if p_from is null or p_to is null or p_from >= p_to or p_to-p_from > interval '10 years' then
    raise exception 'Invalid time range';
  end if;
  with base as materialized (
    select observed_at, value from public.availability_readings
    where observed_at >= p_from and observed_at < p_to
  ), peak as (select max(value) as value from base),
  ordered as (
    select observed_at, lag(observed_at) over(order by observed_at) as previous from base
  ), stats as (
    select count(*) as count, avg(value)::double precision as average, min(value) as minimum,
      max(value) as peak, count(*) filter(where value=0) as zeros,
      round(100.0 * count(*) filter(where value < (select value from peak)*0.1) / nullif(count(*),0), 2) as low_pct,
      round(100.0 * count(*) filter(where value >= (select value from peak)*0.9 and (select value from peak)>0) / nullif(count(*),0), 2) as high_pct
    from base
  ), hours as (
    select date_trunc('hour', observed_at, 'UTC') as time, avg(value)::double precision as average,
      min(value) as minimum, max(value) as maximum, count(*) as samples
    from base group by 1
  ), days as (
    select date_trunc('day', observed_at, 'UTC') as time, avg(value)::double precision as average,
      min(value) as minimum, max(value) as maximum, count(*) as samples,
      round(100.0 * count(*) filter(where value < (select value from peak)*0.1) / nullif(count(*),0),2) as low_pct
    from base group by 1
  ), by_hour as (
    select extract(hour from observed_at at time zone 'UTC')::int as hour,
      avg(value)::double precision as average from base group by 1
  )
  select jsonb_build_object(
    'stats', (select to_jsonb(stats) from stats),
    'peak_time', (select min(observed_at) from base where value=(select value from peak)),
    'gaps', (select count(*) from ordered where observed_at-previous > interval '1 minute'),
    'hours', coalesce((select jsonb_agg(to_jsonb(hours) order by time) from hours),'[]'::jsonb),
    'days', coalesce((select jsonb_agg(to_jsonb(days) order by time) from days),'[]'::jsonb),
    'by_hour', coalesce((select jsonb_agg(to_jsonb(by_hour) order by hour) from by_hour),'[]'::jsonb)
  ) into result;
  return result;
end $$;

create or replace function public.availability_records(
  p_from timestamptz, p_to timestamptz, p_query text default '',
  p_status text default 'all', p_offset integer default 0, p_limit integer default 50
) returns jsonb language plpgsql stable security invoker
set search_path = public, extensions as $$
declare result jsonb;
begin
  if p_from is null or p_to is null or p_from >= p_to or p_to-p_from > interval '10 years'
    or p_status not in ('all','zero','low','normal') or p_offset < 0 then
    raise exception 'Invalid record filter';
  end if;
  with base as materialized (
    select * from public.availability_readings where observed_at >= p_from and observed_at < p_to
  ), peak as (select max(value) as value from base), filtered as materialized (
    select b.*, case when b.value=0 then 'zero' when b.value < (select value from peak)*0.1 then 'low'
      else 'normal' end as status
    from base b where coalesce(p_query,'')='' or b.observed_at::text ilike '%'||p_query||'%'
      or b.source_files::text ilike '%'||p_query||'%'
  ), selected as materialized (
    select * from filtered where p_status='all' or status=p_status
  ), page as (
    select * from selected order by observed_at desc, plot_name, metric
    offset p_offset limit least(greatest(p_limit,1),1000)
  )
  select jsonb_build_object('count',(select count(*) from selected),
    'rows',coalesce((select jsonb_agg(to_jsonb(page) order by observed_at desc) from page),'[]'::jsonb))
    into result;
  return result;
end $$;
revoke all on function public.availability_exploration(timestamptz,timestamptz) from public, anon;
revoke all on function public.availability_records(timestamptz,timestamptz,text,text,integer,integer) from public, anon;
grant execute on function public.availability_exploration(timestamptz,timestamptz) to authenticated;
grant execute on function public.availability_records(timestamptz,timestamptz,text,text,integer,integer) to authenticated;
