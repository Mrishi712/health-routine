-- Close an anonymous-access gap on the leaderboard functions.
--
-- 0001 did `revoke all ... from public` then granted to `authenticated`, which
-- looks sufficient but is not: Supabase ships ALTER DEFAULT PRIVILEGES for the
-- public schema that grant EXECUTE on newly created functions to `anon` and
-- `authenticated` directly. Revoking from PUBLIC does not remove those explicit
-- role grants, so `anon` kept execute rights.
--
-- Because both functions are SECURITY DEFINER (they must be, to see past RLS),
-- that let an unauthenticated caller holding only the publishable anon key
-- enumerate every opted-in user's display name, avatar, weekly points and
-- streak. Revoke it explicitly.

revoke execute on function public.get_leaderboard(integer) from anon;
revoke execute on function public.get_my_rank() from anon;

-- Re-assert the intended grant.
grant execute on function public.get_leaderboard(integer) to authenticated;
grant execute on function public.get_my_rank() to authenticated;
