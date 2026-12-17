-- Build and maintain hourly source documents from the authorized readings.
create or replace function public.availability_rag_prepare(p_from timestamptz, p_to timestamptz)
returns bigint language plpgsql security definer set search_path = '' as $$
declare n bigint;
begin
  if not app_private.is_dashboard_member() then raise exception 'Access denied'; end if;
  if p_from is null or p_to is null or p_from >= p_to or p_to-p_from > interval '10 years' then
    raise exception 'Invalid range';
  end if;
  with chunks as materialized (
    select md5(plot_name || chr(31) || metric || chr(31) || extract(epoch from hour)::text) as id,
      hour as period_start,
      format('Serie %s. Métrica %s. Hora UTC %s. Muestras %s. Promedio %s. Mínimo %s. Máximo %s.',
        plot_name, metric, to_char(hour at time zone 'UTC','YYYY-MM-DD HH24:MI'),
        count(*), round(avg(value),2), min(value), max(value)) as content
    from (
      select plot_name, metric, value, date_trunc('hour', observed_at, 'UTC') as hour
      from public.availability_readings
      where observed_at >= date_trunc('hour', p_from, 'UTC')
        and observed_at < date_trunc('hour', p_to, 'UTC') + interval '1 hour'
    ) s group by plot_name, metric, hour
  ), saved as (
    insert into public.availability_documents(id, period_start, content)
    select id, period_start, content from chunks
    on conflict (id) do update set content=excluded.content, period_start=excluded.period_start,
      embedding=case when availability_documents.content=excluded.content then availability_documents.embedding else null end
    returning id
  ), removed as (
    delete from public.availability_documents d
    where d.period_start >= date_trunc('hour', p_from, 'UTC')
      and d.period_start <= date_trunc('hour', p_to, 'UTC')
      and not exists (select 1 from chunks c where c.id=d.id)
    returning d.id
  ) select count(*) into n from saved;
  return n;
end $$;

-- Only fill embeddings for unchanged, server-generated source text.
create or replace function public.availability_rag_store(p_docs jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app_private.is_dashboard_member() then raise exception 'Access denied'; end if;
  if jsonb_typeof(p_docs) <> 'array' or jsonb_array_length(p_docs) > 64 then
    raise exception 'Invalid batch';
  end if;
  update public.availability_documents d
    set embedding=(x.embedding::text)::extensions.vector(1536)
  from jsonb_to_recordset(p_docs) as x(id text, content text, embedding jsonb)
  where d.id=x.id and d.content=x.content and d.embedding is null;
end $$;

create table if not exists app_private.rag_rate_limits (
  user_id uuid primary key, window_start timestamptz not null, requests integer not null
);
revoke all on app_private.rag_rate_limits from public, anon, authenticated;
create or replace function public.availability_rag_rate_check()
returns boolean language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if not app_private.is_dashboard_member() then return false; end if;
  insert into app_private.rag_rate_limits as r(user_id, window_start, requests)
  values (auth.uid(), now(), 1)
  on conflict (user_id) do update set
    window_start=case when r.window_start <= now()-interval '1 minute' then now() else r.window_start end,
    requests=case when r.window_start <= now()-interval '1 minute' then 1 else r.requests+1 end
  returning requests into n;
  return n <= 12;
end $$;

revoke all on function public.availability_rag_prepare(timestamptz,timestamptz) from public, anon;
revoke all on function public.availability_rag_store(jsonb) from public, anon;
revoke all on function public.availability_rag_rate_check() from public, anon;
grant execute on function public.availability_rag_prepare(timestamptz,timestamptz) to authenticated;
grant execute on function public.availability_rag_store(jsonb) to authenticated;
grant execute on function public.availability_rag_rate_check() to authenticated;

-- Rank all indexed sources inside the selected interval.
create or replace function public.match_availability_documents(
  query_embedding extensions.vector(1536), match_count integer, p_from timestamptz, p_to timestamptz
) returns table(id text, period_start timestamptz, content text, similarity double precision)
language sql stable security invoker set search_path = public, extensions as $$
  with scoped as materialized (
    select d.id, d.period_start, d.content, d.embedding from public.availability_documents d
    where d.embedding is not null and d.period_start + interval '1 hour' > p_from
      and d.period_start < p_to and p_to > p_from and p_to-p_from <= interval '10 years'
  )
  select d.id, d.period_start, d.content, 1 - (d.embedding <=> query_embedding)
  from scoped d order by d.embedding <=> query_embedding limit least(greatest(match_count,1),20);
$$;
revoke all on function public.match_availability_documents(extensions.vector,integer,timestamptz,timestamptz) from public, anon;
grant execute on function public.match_availability_documents(extensions.vector,integer,timestamptz,timestamptz) to authenticated;
