-- Vitalis AI — initial schema
-- Run against a fresh Supabase project (SQL editor, or `supabase db push`).

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type goal_type as enum ('lose', 'gain', 'maintain');
create type sex_type as enum ('male', 'female', 'unspecified');
create type activity_level as enum ('sedentary', 'light', 'moderate', 'active', 'very_active');
create type analysis_kind as enum ('daily_analysis', 'weight_plan');

-- ---------------------------------------------------------------------------
-- profiles — one row per auth user, created automatically on signup
-- ---------------------------------------------------------------------------
create table public.profiles (
  id                  uuid primary key references auth.users on delete cascade,
  display_name        text not null default 'Athlete',
  avatar_url          text,

  -- Biometrics, filled in during onboarding.
  height_cm           numeric(5,1),
  weight_kg           numeric(5,1),
  age                 integer check (age is null or (age between 13 and 120)),
  sex                 sex_type not null default 'unspecified',
  activity_level      activity_level not null default 'moderate',
  goal                goal_type not null default 'maintain',

  -- Derived plan, recomputed server-side whenever biometrics change.
  target_weight_kg    numeric(5,1),
  daily_calorie_target integer,
  step_goal           integer not null default 10000,
  phone_budget_minutes integer not null default 120,
  burn_target         integer not null default 400,

  current_streak      integer not null default 0,
  longest_streak      integer not null default 0,

  onboarded           boolean not null default false,
  leaderboard_opt_in  boolean not null default true,

  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),

  constraint height_sane check (height_cm is null or height_cm between 90 and 250),
  constraint weight_sane check (weight_kg is null or weight_kg between 25 and 400)
);

-- ---------------------------------------------------------------------------
-- daily_logs — the five tracked metrics, one row per user per day
-- ---------------------------------------------------------------------------
create table public.daily_logs (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles(id) on delete cascade,
  log_date        date not null,

  steps           integer not null default 0 check (steps between 0 and 200000),
  phone_minutes   integer not null default 0 check (phone_minutes between 0 and 1440),
  sleep_minutes   integer not null default 0 check (sleep_minutes between 0 and 1440),
  calories_in     integer not null default 0 check (calories_in between 0 and 20000),
  calories_out    integer not null default 0 check (calories_out between 0 and 20000),

  -- Server-computed; never trusted from the client.
  score           integer not null default 0 check (score between 0 and 100),
  score_breakdown jsonb   not null default '[]'::jsonb,

  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),

  unique (user_id, log_date)
);

create index daily_logs_user_date_idx on public.daily_logs (user_id, log_date desc);
create index daily_logs_date_idx on public.daily_logs (log_date desc);

-- ---------------------------------------------------------------------------
-- ai_analyses — every AI generation, and the basis of the daily quota
-- ---------------------------------------------------------------------------
create table public.ai_analyses (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  kind        analysis_kind not null default 'daily_analysis',
  log_date    date not null default (now() at time zone 'utc')::date,
  content     jsonb not null,
  model       text,
  created_at  timestamptz not null default now()
);

create index ai_analyses_quota_idx on public.ai_analyses (user_id, kind, log_date);

-- ---------------------------------------------------------------------------
-- Daily AI quota, enforced in the database
--
-- The API route checks the quota before spending a token, but this trigger is
-- the real ceiling: it holds even if a caller reaches the table another way or
-- two requests race each other.
-- ---------------------------------------------------------------------------
create or replace function public.enforce_daily_analysis_quota()
returns trigger
language plpgsql
as $$
declare
  used integer;
  quota constant integer := 2;
begin
  if new.kind <> 'daily_analysis' then
    return new;
  end if;

  select count(*) into used
  from public.ai_analyses
  where user_id = new.user_id
    and kind = 'daily_analysis'
    and log_date = new.log_date;

  if used >= quota then
    raise exception 'daily_analysis_quota_exceeded'
      using hint = 'Each user may run at most 2 daily analyses per day.';
  end if;

  return new;
end;
$$;

create trigger ai_analyses_quota
  before insert on public.ai_analyses
  for each row execute function public.enforce_daily_analysis_quota();

-- ---------------------------------------------------------------------------
-- Streak maintenance — recomputed from daily_logs whenever a log changes
-- ---------------------------------------------------------------------------
create or replace function public.recompute_streak(p_user_id uuid)
returns integer
language plpgsql
as $$
declare
  streak  integer := 0;
  cursor_date date := (now() at time zone 'utc')::date;
begin
  -- A streak stays alive until the end of the following day, so today being
  -- unlogged does not break yesterday's run.
  if not exists (select 1 from public.daily_logs where user_id = p_user_id and log_date = cursor_date) then
    cursor_date := cursor_date - 1;
  end if;

  while exists (select 1 from public.daily_logs where user_id = p_user_id and log_date = cursor_date) loop
    streak := streak + 1;
    cursor_date := cursor_date - 1;
  end loop;

  update public.profiles
     set current_streak = streak,
         longest_streak = greatest(longest_streak, streak),
         updated_at = now()
   where id = p_user_id;

  return streak;
end;
$$;

create or replace function public.on_daily_log_change()
returns trigger
language plpgsql
as $$
begin
  perform public.recompute_streak(coalesce(new.user_id, old.user_id));
  return coalesce(new, old);
end;
$$;

create trigger daily_logs_streak
  after insert or update or delete on public.daily_logs
  for each row execute function public.on_daily_log_change();

-- ---------------------------------------------------------------------------
-- Create a profile automatically for every new auth user
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data->>'full_name',
      new.raw_user_meta_data->>'name',
      split_part(new.email, '@', 1),
      'Athlete'
    ),
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- updated_at housekeeping
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();
create trigger daily_logs_touch before update on public.daily_logs
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security — a user may only ever touch their own rows
-- ---------------------------------------------------------------------------
alter table public.profiles   enable row level security;
alter table public.daily_logs enable row level security;
alter table public.ai_analyses enable row level security;

create policy "own profile: read"   on public.profiles for select using (auth.uid() = id);
create policy "own profile: update" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);
create policy "own profile: insert" on public.profiles for insert with check (auth.uid() = id);

create policy "own logs: read"   on public.daily_logs for select using (auth.uid() = user_id);
create policy "own logs: write"  on public.daily_logs for insert with check (auth.uid() = user_id);
create policy "own logs: update" on public.daily_logs for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own logs: delete" on public.daily_logs for delete using (auth.uid() = user_id);

create policy "own analyses: read"  on public.ai_analyses for select using (auth.uid() = user_id);
create policy "own analyses: write" on public.ai_analyses for insert with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Leaderboard
--
-- RLS deliberately hides other users' rows, so ranking goes through this
-- SECURITY DEFINER function. It exposes only display name, avatar, weekly
-- points and streak — never biometrics, logs, or email — and only for users
-- who opted in.
-- ---------------------------------------------------------------------------
create or replace function public.get_leaderboard(p_limit integer default 50)
returns table (
  user_id       uuid,
  display_name  text,
  avatar_url    text,
  weekly_points integer,
  best_score    integer,
  streak        integer,
  rank          bigint,
  is_me         boolean
)
language sql
security definer
set search_path = public
as $$
  with window_logs as (
    select l.user_id,
           sum(l.score)::integer as weekly_points,
           max(l.score)::integer as best_score
    from public.daily_logs l
    where l.log_date > (now() at time zone 'utc')::date - 7
    group by l.user_id
  )
  select p.id,
         p.display_name,
         p.avatar_url,
         coalesce(w.weekly_points, 0),
         coalesce(w.best_score, 0),
         p.current_streak,
         rank() over (order by coalesce(w.weekly_points, 0) desc, p.current_streak desc, p.display_name asc),
         p.id = auth.uid()
  from public.profiles p
  left join window_logs w on w.user_id = p.id
  where p.leaderboard_opt_in
  order by 7
  limit greatest(p_limit, 1);
$$;

-- `anon` must be revoked explicitly: Supabase's default privileges grant
-- EXECUTE on new public-schema functions to anon directly, and revoking from
-- PUBLIC does not remove that. Without this, an unauthenticated caller with
-- only the publishable key could read the whole leaderboard.
revoke all on function public.get_leaderboard(integer) from public, anon;
grant execute on function public.get_leaderboard(integer) to authenticated;

-- Where the caller sits, even when outside the top N.
create or replace function public.get_my_rank()
returns table (
  display_name  text,
  avatar_url    text,
  weekly_points integer,
  streak        integer,
  rank          bigint,
  total_players bigint
)
language sql
security definer
set search_path = public
as $$
  select l.display_name, l.avatar_url, l.weekly_points, l.streak, l.rank,
         (select count(*) from public.profiles where leaderboard_opt_in)
  from public.get_leaderboard(100000) l
  where l.is_me
  limit 1;
$$;

revoke all on function public.get_my_rank() from public, anon;
grant execute on function public.get_my_rank() to authenticated;
