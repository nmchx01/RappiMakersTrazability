alter table public.availability_documents add column if not exists embedding_gte extensions.vector(384);

create or replace function app_private.invalidate_gte_embedding()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.content is distinct from old.content then new.embedding_gte := null; end if;
  return new;
end $$;
drop trigger if exists invalidate_gte_embedding on public.availability_documents;
create trigger invalidate_gte_embedding before update of content on public.availability_documents
  for each row execute function app_private.invalidate_gte_embedding();

create or replace function public.availability_rag_store_gte(p_docs jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app_private.is_dashboard_member() then raise exception 'Access denied'; end if;
  if jsonb_typeof(p_docs) <> 'array' or jsonb_array_length(p_docs) > 8 then raise exception 'Invalid batch'; end if;
  update public.availability_documents d set embedding_gte=(x.embedding::text)::extensions.vector(384)
  from jsonb_to_recordset(p_docs) as x(id text, content text, embedding jsonb)
  where d.id=x.id and d.content=x.content and d.embedding_gte is null;
end $$;
create or replace function public.match_availability_gte(
  query_embedding extensions.vector(384), p_from timestamptz, p_to timestamptz
) returns table(id text, period_start timestamptz, content text, similarity double precision)
language sql stable security invoker set search_path = public, extensions as $$
  select d.id, d.period_start, d.content, 1 - (d.embedding_gte <=> query_embedding)
  from public.availability_documents d
  where d.embedding_gte is not null and d.period_start + interval '1 hour' > p_from
    and d.period_start < p_to and p_to > p_from and p_to-p_from <= interval '10 years'
  order by d.embedding_gte <=> query_embedding limit 8;
$$;
revoke all on function public.availability_rag_store(jsonb) from authenticated;
revoke all on function public.availability_rag_store_gte(jsonb) from public, anon;
revoke all on function public.match_availability_gte(extensions.vector,timestamptz,timestamptz) from public, anon;
grant execute on function public.availability_rag_store_gte(jsonb) to authenticated;
grant execute on function public.match_availability_gte(extensions.vector,timestamptz,timestamptz) to authenticated;
