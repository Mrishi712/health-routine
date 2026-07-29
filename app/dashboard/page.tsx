import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { getOrCreateProfile } from "@/lib/supabase/profile";
import { AppShell } from "@/components/app-shell";
import { calculateScore } from "@/lib/scoring";
import { targetsForProfile } from "@/lib/targets";
import { getQuotaState, utcToday } from "@/lib/ai/quota";
import { DashboardClient } from "./dashboard-client";
import type { DailyAnalysis, DailyLog } from "@/lib/supabase/types";

export const metadata = { title: "Dashboard — Vitalis AI" };
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const profile = await getOrCreateProfile(supabase, user);
  if (!profile.onboarded) redirect("/onboarding");

  const today = utcToday();

  const [{ data: todayLog }, { data: history }, quota, { data: latestAnalysis }] = await Promise.all([
    supabase.from("daily_logs").select("*").eq("user_id", user.id).eq("log_date", today).maybeSingle<DailyLog>(),
    supabase
      .from("daily_logs")
      .select("log_date, score")
      .eq("user_id", user.id)
      .order("log_date", { ascending: false })
      .limit(14),
    getQuotaState(supabase, user.id, today),
    supabase
      .from("ai_analyses")
      .select("content, created_at")
      .eq("user_id", user.id)
      .eq("kind", "daily_analysis")
      .eq("log_date", today)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const targets = targetsForProfile(profile);
  const score = todayLog
    ? calculateScore(
        {
          steps: todayLog.steps,
          phoneMinutes: todayLog.phone_minutes,
          sleepMinutes: todayLog.sleep_minutes,
          caloriesIn: todayLog.calories_in,
          caloriesOut: todayLog.calories_out,
        },
        targets,
      )
    : null;

  // Week-over-week movement, for the "+4% vs LW" chip.
  const recent = (history ?? []).slice(0, 7).map((h) => h.score);
  const previous = (history ?? []).slice(7, 14).map((h) => h.score);
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  const weekDelta = previous.length > 0 ? Math.round(avg(recent) - avg(previous)) : null;

  return (
    <AppShell profile={profile} active="/dashboard">
      <DashboardClient
        profile={profile}
        targets={targets}
        todayLog={todayLog ?? null}
        initialScore={score}
        initialQuota={quota}
        initialAnalysis={(latestAnalysis?.content as DailyAnalysis | undefined) ?? null}
        history={(history ?? []).slice().reverse()}
        weekDelta={weekDelta}
      />
    </AppShell>
  );
}
