import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

/** Hard ceiling on AI daily-analysis runs per user per day. */
export const DAILY_ANALYSIS_QUOTA = 2;

export interface QuotaState {
  used: number;
  remaining: number;
  limit: number;
  resetsAt: string;
}

/** UTC day key, matching the `log_date` default in the database. */
export function utcToday(): string {
  return new Date().toISOString().slice(0, 10);
}

function nextUtcMidnight(): string {
  const d = new Date();
  d.setUTCHours(24, 0, 0, 0);
  return d.toISOString();
}

/**
 * Reads how much of today's analysis quota is left.
 *
 * This is the advisory check used to render the UI and to fail fast. The
 * authoritative limit is the `ai_analyses_quota` trigger in the database,
 * which also closes the race between two concurrent requests.
 */
export async function getQuotaState(
  supabase: SupabaseClient,
  userId: string,
  date = utcToday(),
): Promise<QuotaState> {
  const { count, error } = await supabase
    .from("ai_analyses")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("kind", "daily_analysis")
    .eq("log_date", date);

  if (error) {
    // Fail closed: if we cannot verify the quota, do not hand out a free run.
    return { used: DAILY_ANALYSIS_QUOTA, remaining: 0, limit: DAILY_ANALYSIS_QUOTA, resetsAt: nextUtcMidnight() };
  }

  const used = count ?? 0;
  return {
    used,
    remaining: Math.max(0, DAILY_ANALYSIS_QUOTA - used),
    limit: DAILY_ANALYSIS_QUOTA,
    resetsAt: nextUtcMidnight(),
  };
}

/** True when the Postgres trigger rejected the insert for quota reasons. */
export function isQuotaViolation(error: { message?: string } | null): boolean {
  return Boolean(error?.message?.includes("daily_analysis_quota_exceeded"));
}
