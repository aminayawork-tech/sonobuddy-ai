-- Anonymous tap analytics + purchases for the admin dashboard at /admin/heatmap.
-- Records which screens are opened and where people tap (positions only, never what they type), with a
-- random install ID that is not linked to an account. Run once in Supabase → SQL Editor. Safe to run again.

-- ── Admins (who can open /admin/heatmap) ─────────────────────────────────────
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  note text,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins a where a.user_id = auth.uid());
$$;

-- ── Events ───────────────────────────────────────────────────────────────────
create table if not exists public.analytics_events (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  day date not null default (now() at time zone 'utc')::date,
  platform text not null check (platform in ('web', 'ios', 'android')),
  env text not null default 'prod' check (env in ('prod', 'test')),
  install_id text not null,
  session_id text not null,
  screen text not null,
  kind text not null check (kind in ('view', 'tap', 'event')),
  -- Named moments (paywall funnel, finished study sessions); detail is a screen path or short label
  name text,
  detail text,
  -- Website only: where the visit came from (another site's domain, ?utm_source=, or "direct")
  ref text,
  -- Tap position: x as a fraction of the screen width; y in CSS pixels from the top of the scrolled
  -- content ('content' layer) or from the nearer screen edge for fixed bars ('fixed' layer)
  x real,
  y real,
  layer text check (layer in ('content', 'fixed')),
  vw smallint,
  vh smallint
);
create index if not exists analytics_events_day_idx on public.analytics_events (platform, env, day, screen);
create index if not exists analytics_events_session_idx on public.analytics_events (platform, env, session_id, created_at);

create table if not exists public.purchases (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  day date not null default (now() at time zone 'utc')::date,
  platform text not null check (platform in ('ios', 'android')),
  env text not null default 'prod' check (env in ('prod', 'test')),
  install_id text not null,
  product_id text not null,
  price numeric(10, 2),
  currency text,
  is_test boolean not null default false
);
create index if not exists purchases_day_idx on public.purchases (platform, day);

alter table public.analytics_events enable row level security;
alter table public.purchases enable row level security;

-- Anyone using the app may add rows; only admins can read, clear or re-label them
drop policy if exists "anyone adds events" on public.analytics_events;
create policy "anyone adds events" on public.analytics_events for insert to anon, authenticated with check (true);
drop policy if exists "admins read events" on public.analytics_events;
create policy "admins read events" on public.analytics_events for select to authenticated using (public.is_admin());
drop policy if exists "admins delete events" on public.analytics_events;
create policy "admins delete events" on public.analytics_events for delete to authenticated using (public.is_admin());

drop policy if exists "anyone adds purchases" on public.purchases;
create policy "anyone adds purchases" on public.purchases for insert to anon, authenticated with check (is_test = false);
drop policy if exists "admins read purchases" on public.purchases;
create policy "admins read purchases" on public.purchases for select to authenticated using (public.is_admin());
drop policy if exists "admins mark test purchases" on public.purchases;
create policy "admins mark test purchases" on public.purchases for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Newer Supabase projects don't grant table access automatically for tables made in the SQL Editor
grant usage on schema public to anon, authenticated;
grant insert on public.analytics_events to anon, authenticated;
grant insert on public.purchases to anon, authenticated;
grant select, delete on public.analytics_events to authenticated;
grant select, update on public.purchases to authenticated;
grant usage, select on sequence public.analytics_events_id_seq to anon, authenticated;
grant usage, select on sequence public.purchases_id_seq to anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;

-- ── Dashboard functions (admin only) ─────────────────────────────────────────

-- Per-screen totals for one day
create or replace function public.analytics_screens(p_platform text, p_env text, p_day date)
returns table (screen text, sessions bigint, views bigint, taps bigint)
language sql stable security definer set search_path = public as $$
  select e.screen,
         count(distinct e.session_id) as sessions,
         count(*) filter (where e.kind = 'view') as views,
         count(*) filter (where e.kind = 'tap') as taps
  from analytics_events e
  where public.is_admin() and e.platform = p_platform and e.env = p_env and e.day = p_day
    and e.kind in ('view', 'tap')
  group by e.screen
  order by views desc, taps desc;
$$;

-- Everything the Overview cards need, in one call
create or replace function public.analytics_overview(p_platform text, p_env text)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  m_start date := date_trunc('month', now() at time zone 'utc')::date;
  prev_start date := (date_trunc('month', now() at time zone 'utc') - interval '1 month')::date;
  day_n int := extract(day from now() at time zone 'utc')::int;
  result jsonb;
begin
  if not public.is_admin() then
    raise exception 'not allowed';
  end if;
  select jsonb_build_object(
    'first_day', (select min(day) from analytics_events where platform = p_platform and env = p_env),
    'sessions_month', (select count(distinct session_id) from analytics_events where platform = p_platform and env = p_env and day >= m_start),
    'sessions_prev', (select count(distinct session_id) from analytics_events where platform = p_platform and env = p_env and day >= prev_start and day < prev_start + day_n),
    'views_month', (select count(*) from analytics_events where platform = p_platform and env = p_env and day >= m_start and kind = 'view'),
    'taps_month', (select count(*) from analytics_events where platform = p_platform and env = p_env and day >= m_start and kind = 'tap'),
    'views_by_month', (
      select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'), 'views', v) order by m), '[]'::jsonb)
      from (
        select date_trunc('month', day) as m, count(*) as v from analytics_events
        where platform = p_platform and env = p_env and kind = 'view' and day >= (m_start - interval '5 months')
        group by 1
      ) t
    ),
    'sessions_by_day', (
      select coalesce(jsonb_agg(jsonb_build_object('day', d, 'sessions', s) order by d), '[]'::jsonb)
      from (
        select day as d, count(distinct session_id) as s from analytics_events
        where platform = p_platform and env = p_env and day >= (now() at time zone 'utc')::date - 29
        group by day
      ) t
    ),
    'top_pages', (
      select coalesce(jsonb_agg(jsonb_build_object('screen', screen, 'views', v) order by v desc), '[]'::jsonb)
      from (
        select screen, count(*) as v from analytics_events
        where platform = p_platform and env = p_env and kind = 'view'
        group by screen order by v desc limit 20
      ) t
    ),
    'paywall', (
      select jsonb_build_object(
        'views', count(*) filter (where name = 'paywall_view'),
        'unlock', count(*) filter (where name = 'paywall_unlock'),
        'purchased', count(*) filter (where name = 'paywall_purchase'),
        'dismissed', count(*) filter (where name = 'paywall_dismiss'))
      from analytics_events where platform = p_platform and env = p_env and kind = 'event'
    ),
    'paywall_triggers', (
      select coalesce(jsonb_agg(jsonb_build_object('trigger', detail, 'views', v) order by v desc), '[]'::jsonb)
      from (
        select detail, count(*) as v from analytics_events
        where platform = p_platform and env = p_env and kind = 'event' and name = 'paywall_view'
        group by detail order by v desc limit 10
      ) t
    ),
    'sources', (
      select coalesce(jsonb_agg(jsonb_build_object('source', ref, 'sessions', v) order by v desc), '[]'::jsonb)
      from (
        select ref, count(distinct session_id) as v from analytics_events
        where platform = p_platform and env = p_env and kind = 'view' and ref is not null
          and day >= (now() at time zone 'utc')::date - 29
        group by ref order by v desc limit 20
      ) t
    )
  ) into result;
  return result;
end;
$$;

-- Everything the Day section needs
create or replace function public.analytics_day(p_platform text, p_env text, p_day date)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  result jsonb;
begin
  if not public.is_admin() then
    raise exception 'not allowed';
  end if;
  select jsonb_build_object(
    'sessions', (select count(distinct session_id) from analytics_events where platform = p_platform and env = p_env and day = p_day),
    'views', (select count(*) from analytics_events where platform = p_platform and env = p_env and day = p_day and kind = 'view'),
    'taps', (select count(*) from analytics_events where platform = p_platform and env = p_env and day = p_day and kind = 'tap'),
    'paywall', (
      select jsonb_build_object(
        'views', count(*) filter (where name = 'paywall_view'),
        'unlock', count(*) filter (where name = 'paywall_unlock'),
        'purchased', count(*) filter (where name = 'paywall_purchase'),
        'dismissed', count(*) filter (where name = 'paywall_dismiss'))
      from analytics_events where platform = p_platform and env = p_env and day = p_day and kind = 'event'
    ),
    'top_trigger', (
      select jsonb_build_object('trigger', detail, 'views', count(*)) from analytics_events
      where platform = p_platform and env = p_env and day = p_day and kind = 'event' and name = 'paywall_view'
      group by detail order by count(*) desc limit 1
    ),
    'activity', (
      select coalesce(jsonb_agg(jsonb_build_object('what', detail, 'count', c) order by c desc), '[]'::jsonb)
      from (
        select detail, count(*) as c from analytics_events
        where platform = p_platform and env = p_env and day = p_day and kind = 'event' and name = 'session_done'
        group by detail
      ) t
    ),
    'journeys', (
      select coalesce(jsonb_agg(screens order by started desc), '[]'::jsonb)
      from (
        select min(created_at) as started, jsonb_agg(screen order by created_at) as screens
        from analytics_events
        where platform = p_platform and env = p_env and day = p_day and kind = 'view'
        group by session_id order by min(created_at) desc limit 40
      ) t
    )
  ) into result;
  return result;
end;
$$;

-- Days that have data, newest first (for the day picker)
create or replace function public.analytics_days(p_platform text, p_env text)
returns table (day date)
language sql stable security definer set search_path = public as $$
  select distinct e.day from analytics_events e
  where public.is_admin() and e.platform = p_platform and e.env = p_env
  order by e.day desc limit 120;
$$;

-- ── Make yourself an admin ───────────────────────────────────────────────────
-- Replace the email below with the one you sign in to SonoBuddy AI with, then run this line:
-- insert into public.admins (user_id, note)
--   select id, 'owner' from auth.users where email = 'you@example.com'
--   on conflict (user_id) do nothing;
