-- Access can be pre-approved before a user confirms their Supabase Auth email.
create table if not exists app_private.dashboard_allowed_emails (
  email text primary key check (email = lower(trim(email)))
);
revoke all on app_private.dashboard_allowed_emails from public, anon, authenticated;
create or replace function app_private.is_dashboard_member()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from auth.users u join app_private.dashboard_allowed_emails a
    on a.email = lower(u.email) where u.id = auth.uid() and u.email_confirmed_at is not null);
$$;
