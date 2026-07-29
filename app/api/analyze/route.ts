import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { generateDailyAnalysis } from "@/lib/ai/analysis";
import { DAILY_ANALYSIS_QUOTA, getQuotaState, isQuotaViolation, utcToday } from "@/lib/ai/quota";
import { calculateScore } from "@/lib/scoring";
import { targetsForProfile } from "@/lib/targets";
import type { DailyLog, Profile } from "@/lib/supabase/types";

export const dynamic = "force-dynamic";

/** GET — current quota state and today's most recent analysis, if any. */
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const today = utcToday();
  const quota = await getQuotaState(supabase, user.id, today);

  const { data: latest } = await supabase
    .from("ai_analyses")
    .select("content, created_at, model")
    .eq("user_id", user.id)
    .eq("kind", "daily_analysis")
    .eq("log_date", today)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  return NextResponse.json({ quota, latest: latest ?? null });
}

/**
 * Runs the AI analysis for today, capped at DAILY_ANALYSIS_QUOTA per user
 * per UTC day.
 *
 * Order matters: the row is inserted (and the DB trigger consulted) *before*
 * the response is returned, so two concurrent requests cannot both slip past
 * the advisory count check.
 */
export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const today = utcToday();

  const quota = await getQuotaState(supabase, user.id, today);
  if (quota.remaining <= 0) {
    return NextResponse.json(
      {
        error: "Daily analysis limit reached",
        message: `You've used all ${DAILY_ANALYSIS_QUOTA} analyses for today. Your quota resets at midnight UTC.`,
        quota,
      },
      { status: 429 },
    );
  }

  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).single<Profile>();
  if (!profile) return NextResponse.json({ error: "Profile not found" }, { status: 404 });

  const { data: todayLog } = await supabase
    .from("daily_logs")
    .select("*")
    .eq("user_id", user.id)
    .eq("log_date", today)
    .maybeSingle<DailyLog>();

  if (!todayLog) {
    return NextResponse.json(
      { error: "Nothing to analyse", message: "Log today's metrics before running an analysis." },
      { status: 400 },
    );
  }

  // Recompute rather than trusting the stored breakdown, so an analysis always
  // describes the current scoring rules and targets.
  const score = calculateScore(
    {
      steps: todayLog.steps,
      phoneMinutes: todayLog.phone_minutes,
      sleepMinutes: todayLog.sleep_minutes,
      caloriesIn: todayLog.calories_in,
      caloriesOut: todayLog.calories_out,
    },
    targetsForProfile(profile),
  );

  const { data: history } = await supabase
    .from("daily_logs")
    .select("log_date, score")
    .eq("user_id", user.id)
    .lt("log_date", today)
    .order("log_date", { ascending: false })
    .limit(7);

  const { analysis, model, degraded, error } = await generateDailyAnalysis(
    profile,
    score,
    (history ?? []).reverse(),
  );

  // Record the run. The trigger is the authoritative quota gate.
  const { error: insertError } = await supabase.from("ai_analyses").insert({
    user_id: user.id,
    kind: "daily_analysis",
    log_date: today,
    content: analysis,
    model,
  });

  if (insertError) {
    if (isQuotaViolation(insertError)) {
      return NextResponse.json(
        {
          error: "Daily analysis limit reached",
          message: `You've used all ${DAILY_ANALYSIS_QUOTA} analyses for today. Your quota resets at midnight UTC.`,
          quota: await getQuotaState(supabase, user.id, today),
        },
        { status: 429 },
      );
    }
    return NextResponse.json({ error: insertError.message }, { status: 500 });
  }

  return NextResponse.json({
    analysis,
    score,
    degraded,
    degradedReason: degraded ? (error ?? "AI provider not configured — showing rule-based analysis") : undefined,
    quota: await getQuotaState(supabase, user.id, today),
  });
}
