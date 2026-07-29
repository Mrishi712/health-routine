import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { Profile } from "./types";

/**
 * Loads the caller's profile, creating it if it is missing.
 *
 * A signed-in user with no profile row used to redirect to /login, which the
 * middleware bounced straight back to /dashboard — an infinite loop that
 * rendered as a blank, endlessly-loading page. The row can legitimately be
 * absent for accounts created before the `on_auth_user_created` trigger
 * existed, so the fix is to heal the gap rather than redirect.
 *
 * Throws (rather than returning null) if the row can neither be read nor
 * created: a visible error beats a silent redirect loop.
 */
export async function getOrCreateProfile(supabase: SupabaseClient, user: User): Promise<Profile> {
  const { data: existing, error: readError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle<Profile>();

  if (existing) return existing;

  if (readError) {
    throw new Error(
      `Could not read your profile: ${readError.message}. ` +
        "Check that supabase/migrations/0001_init.sql has been run against this project.",
    );
  }

  const meta = user.user_metadata ?? {};
  const fallbackName =
    (typeof meta.full_name === "string" && meta.full_name) ||
    (typeof meta.name === "string" && meta.name) ||
    user.email?.split("@")[0] ||
    "Athlete";

  const { data: created, error: writeError } = await supabase
    .from("profiles")
    .insert({
      id: user.id,
      display_name: fallbackName,
      avatar_url: typeof meta.avatar_url === "string" ? meta.avatar_url : null,
    })
    .select()
    .single<Profile>();

  if (created) return created;

  /*
   * 23505 = unique violation on profiles_pkey. RLS evaluates WITH CHECK before
   * the unique index write, so reaching this error proves auth.uid() = id
   * passed: the row exists, we simply cannot read it. That points at a missing
   * SELECT policy rather than missing data.
   */
  if (writeError?.code === "23505") {
    const { data: retry } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle<Profile>();

    if (retry) return retry;

    throw new Error(
      "Your profile row already exists but is not readable, which means the " +
        '"own profile: read" RLS policy on public.profiles is missing. ' +
        "Run supabase/migrations/0004_repair_rls_policies.sql in the Supabase SQL editor.",
    );
  }

  throw new Error(
    `Could not create your profile: ${writeError?.message ?? "unknown error"}. ` +
      "Check that every file in supabase/migrations/ has been run against this project.",
  );
}
