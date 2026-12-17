-- Retrieve fresh hourly evidence without an external embedding service.
create or replace function public.availability_retrieve(
  p_query text, p_from timestamptz, p_to timestamptz
) returns table(id text, period_start timestamptz, content text)
language sql stable security invoker set search_path = public, extensions as $$
  with hourly as (
    select date_trunc('hour', observed_at, 'UTC') as hour,
      avg(value) as average, min(value) as minimum, max(value) as maximum, count(*) as samples
    from public.availability_readings
    where observed_at >= p_from and observed_at < p_to
      and p_to > p_from and p_to-p_from <= interval '10 years'
    group by 1
  ), docs as (
    select hour, format('Hora UTC %s. Promedio %s, mínimo %s, máximo %s, lecturas %s.',
      to_char(hour at time zone 'UTC','YYYY-MM-DD HH24:MI'),
      round(average, 0), minimum, maximum, samples) as content from hourly
  )
  select md5(hour::text), hour, content from docs
  order by ts_rank(to_tsvector('spanish',content), websearch_to_tsquery('spanish',left(p_query,1000))) desc,
    hour desc limit 8;
$$;
revoke all on function public.availability_retrieve(text,timestamptz,timestamptz) from public, anon;
grant execute on function public.availability_retrieve(text,timestamptz,timestamptz) to authenticated;
