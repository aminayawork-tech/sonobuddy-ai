-- ============================================================
-- Security baseline: resets every app table's access rules to the
-- intended state, whatever has been changed in the dashboard since.
--
-- This file is safe to run more than once. It:
--   1. turns row-level security back on for every app table,
--   2. drops every policy on those tables and recreates only the intended ones,
--   3. takes all table privileges away from anon / authenticated and
--      grants back only what the app uses,
--   4. stops the browser calling the server-only billing functions.
--
-- Run it in: Supabase Dashboard → SQL Editor → New query → Run.
-- The server (service role key) bypasses all of this, so purchases,
-- scan counting and account deletion keep working.
-- ============================================================

-- Onboarding columns from 005, in case 005 was never run (needed for the grants below).
alter table public.profiles
  add column if not exists role          text,
  add column if not exists focus_areas   text[] not null default '{}',
  add column if not exists onboarded_at  timestamptz;

-- 1. Row-level security on ---------------------------------------
alter table public.profiles         enable row level security;
alter table public.scan_history     enable row level security;
alter table public.admins           enable row level security;
alter table public.analytics_events enable row level security;
alter table public.purchases        enable row level security;

-- 2. Policies: drop everything, recreate only what's intended -----
do $$
declare p record;
begin
  for p in
    select policyname, tablename from pg_policies
    where schemaname = 'public'
      and tablename in ('profiles', 'scan_history', 'admins', 'analytics_events', 'purchases')
  loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

-- Profiles: each user reads and edits only their own row (editable columns limited below)
create policy "profiles: select own" on public.profiles
  for select to authenticated using (auth.uid() = id);
create policy "profiles: update own" on public.profiles
  for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

-- Scan history: each user owns their own rows
create policy "users own their scan history" on public.scan_history
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Admins: no policies on purpose. Only is_admin() (security definer) and the
-- SQL Editor can read it; nobody can add themselves from the app.

-- Analytics: anyone using the app may add rows; only admins read, clear or re-label them
create policy "anyone adds events" on public.analytics_events
  for insert to anon, authenticated
  with check (platform in ('web', 'ios', 'android') and env in ('prod', 'test'));
create policy "admins read events" on public.analytics_events
  for select to authenticated using (public.is_admin());
create policy "admins delete events" on public.analytics_events
  for delete to authenticated using (public.is_admin());

create policy "anyone adds purchases" on public.purchases
  for insert to anon, authenticated
  with check (is_test = false and platform in ('ios', 'android') and env in ('prod', 'test'));
create policy "admins read purchases" on public.purchases
  for select to authenticated using (public.is_admin());
create policy "admins mark test purchases" on public.purchases
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- 3. Table privileges: remove everything, grant back only what's used
revoke all on public.profiles, public.scan_history, public.admins,
              public.analytics_events, public.purchases
  from anon, authenticated;

grant usage on schema public to anon, authenticated;

-- Profiles: read own row; edit only name + onboarding answers (never tier, counts or purchase ids)
grant select on public.profiles to authenticated;
grant update (full_name, role, focus_areas, onboarded_at) on public.profiles to authenticated;

-- Scan history: the signed-in user's own rows
grant select, insert, update, delete on public.scan_history to authenticated;

-- Analytics
grant insert on public.analytics_events to anon, authenticated;
grant insert on public.purchases        to anon, authenticated;
grant select, delete on public.analytics_events to authenticated;
grant select, update on public.purchases        to authenticated;
grant usage, select on sequence public.analytics_events_id_seq to anon, authenticated;
grant usage, select on sequence public.purchases_id_seq        to anon, authenticated;

-- 4. Functions -----------------------------------------------------
-- Billing helpers take any user id, so only the server may call them.
revoke execute on function public.check_scan_status(uuid)    from public, anon, authenticated;
revoke execute on function public.increment_scan_count(uuid) from public, anon, authenticated;
grant  execute on function public.check_scan_status(uuid)    to service_role;
grant  execute on function public.increment_scan_count(uuid) to service_role;

-- Signup trigger: runs on its own, never called from the app.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- Admin check + dashboard: signed-in only (each one checks is_admin() itself).
revoke execute on function public.is_admin()                            from public, anon;
revoke execute on function public.analytics_overview(text, text)        from public, anon;
revoke execute on function public.analytics_days(text, text)            from public, anon;
revoke execute on function public.analytics_day(text, text, date)       from public, anon;
revoke execute on function public.analytics_screens(text, text, date)   from public, anon;
grant  execute on function public.is_admin()                            to authenticated;
grant  execute on function public.analytics_overview(text, text)        to authenticated;
grant  execute on function public.analytics_days(text, text)            to authenticated;
grant  execute on function public.analytics_day(text, text, date)       to authenticated;
grant  execute on function public.analytics_screens(text, text, date)   to authenticated;

-- Fixed search path (Advisor: "Function Search Path Mutable")
alter function public.set_updated_at() set search_path = '';

-- Make the API pick up the changes right away
notify pgrst, 'reload schema';

-- ── Check afterwards (optional) ─────────────────────────────────────
-- Every row should say rls_on = true:
-- select relname, relrowsecurity as rls_on from pg_class
-- where relnamespace = 'public'::regnamespace
--   and relname in ('profiles','scan_history','admins','analytics_events','purchases');
