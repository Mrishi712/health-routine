-- Backfill profiles for auth users that don't have one.
--
-- Accounts created before 0001 ran have no profile row, because the
-- `on_auth_user_created` trigger did not exist yet. In the app that presented
-- as an infinite redirect loop and a blank page. The app now self-heals on
-- next load, but this fixes existing rows in one pass.

insert into public.profiles (id, display_name, avatar_url)
select
  u.id,
  coalesce(
    u.raw_user_meta_data->>'full_name',
    u.raw_user_meta_data->>'name',
    split_part(u.email, '@', 1),
    'Athlete'
  ),
  u.raw_user_meta_data->>'avatar_url'
from auth.users u
left join public.profiles p on p.id = u.id
where p.id is null
on conflict (id) do nothing;
