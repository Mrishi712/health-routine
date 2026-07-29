-- Idempotently (re)create RLS and every policy for the three user tables.
--
-- Symptom this repairs: a signed-in user's profile row exists (INSERT fails
-- with 23505 duplicate key) but SELECT returns zero rows. That combination
-- means the read policy is absent while the insert policy is present — i.e.
-- 0001 was only partially applied, which happens when an earlier statement
-- (commonly `create type ... already exists`) aborts the rest of the script.
--
-- Safe to run repeatedly, and safe to run on a healthy project.

alter table public.profiles    enable row level security;
alter table public.daily_logs  enable row level security;
alter table public.ai_analyses enable row level security;

-- ── profiles ─────────────────────────────────────────────────────────
drop policy if exists "own profile: read"   on public.profiles;
drop policy if exists "own profile: update" on public.profiles;
drop policy if exists "own profile: insert" on public.profiles;

create policy "own profile: read"   on public.profiles for select using (auth.uid() = id);
create policy "own profile: update" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);
create policy "own profile: insert" on public.profiles for insert with check (auth.uid() = id);

-- ── daily_logs ───────────────────────────────────────────────────────
drop policy if exists "own logs: read"   on public.daily_logs;
drop policy if exists "own logs: write"  on public.daily_logs;
drop policy if exists "own logs: update" on public.daily_logs;
drop policy if exists "own logs: delete" on public.daily_logs;

create policy "own logs: read"   on public.daily_logs for select using (auth.uid() = user_id);
create policy "own logs: write"  on public.daily_logs for insert with check (auth.uid() = user_id);
create policy "own logs: update" on public.daily_logs for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own logs: delete" on public.daily_logs for delete using (auth.uid() = user_id);

-- ── ai_analyses ──────────────────────────────────────────────────────
drop policy if exists "own analyses: read"  on public.ai_analyses;
drop policy if exists "own analyses: write" on public.ai_analyses;

create policy "own analyses: read"  on public.ai_analyses for select using (auth.uid() = user_id);
create policy "own analyses: write" on public.ai_analyses for insert with check (auth.uid() = user_id);

-- ── Verify: every table below must report 3, 4 and 2 policies ────────
select tablename, count(*) as policy_count
from pg_policies
where schemaname = 'public'
  and tablename in ('profiles', 'daily_logs', 'ai_analyses')
group by tablename
order by tablename;
