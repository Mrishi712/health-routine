import { NextResponse } from "next/server";
import { z } from "zod";

import { createClient } from "@/lib/supabase/server";
import { calculateScore } from "@/lib/scoring";
import { targetsForProfile } from "@/lib/targets";
import { utcToday } from "@/lib/ai/quota";
import type { Profile } from "@/lib/supabase/types";

const logSchema = z.object({
  logDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  steps: z.number().int().min(0).max(200_000),
  phoneMinutes: z.number().int().min(0).max(1440),
  sleepMinutes: z.number().int().min(0).max(1440),
  caloriesIn: z.number().int().min(0).max(20_000),
  caloriesOut: z.number().int().min(0).max(20_000),
});

/**
 * Records (or replaces) one day's metrics.
 *
 * The score is always recomputed here from the stored profile targets — the
 * client never supplies a score, otherwise the leaderboard would be trivially
 * forgeable.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = logSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid metrics", issues: parsed.error.flatten().fieldErrors },
      { status: 422 },
    );
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single<Profile>();

  if (profileError || !profile) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const input = parsed.data;
  const score = calculateScore(
    {
      steps: input.steps,
      phoneMinutes: input.phoneMinutes,
      sleepMinutes: input.sleepMinutes,
      caloriesIn: input.caloriesIn,
      caloriesOut: input.caloriesOut,
    },
    targetsForProfile(profile),
  );

  const { data: saved, error: saveError } = await supabase
    .from("daily_logs")
    .upsert(
      {
        user_id: user.id,
        log_date: input.logDate ?? utcToday(),
        steps: input.steps,
        phone_minutes: input.phoneMinutes,
        sleep_minutes: input.sleepMinutes,
        calories_in: input.caloriesIn,
        calories_out: input.caloriesOut,
        score: score.total,
        score_breakdown: score.breakdown,
      },
      { onConflict: "user_id,log_date" },
    )
    .select()
    .single();

  if (saveError) {
    return NextResponse.json({ error: saveError.message }, { status: 500 });
  }

  // The streak trigger has already run; read back the fresh value.
  const { data: refreshed } = await supabase
    .from("profiles")
    .select("current_streak, longest_streak")
    .eq("id", user.id)
    .single();

  return NextResponse.json({
    log: saved,
    score,
    streak: refreshed?.current_streak ?? profile.current_streak,
    longestStreak: refreshed?.longest_streak ?? profile.longest_streak,
  });
}
