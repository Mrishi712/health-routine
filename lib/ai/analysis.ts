/**
 * Prompt construction + schema validation for the two AI surfaces:
 *   1. the daily activity analysis & recommendations (quota-limited), and
 *   2. the onboarding weight-plan narrative.
 *
 * Both have deterministic fallbacks, so an unconfigured or failing model
 * degrades the copy without breaking the page.
 */

import "server-only";
import { z } from "zod";

import { chatJson, isConfigured, type AiResult } from "./openrouter";
import { GOAL_LABELS, type WeightPlan } from "@/lib/health";
import type { MetricScore, ScoreResult } from "@/lib/scoring";
import type { DailyAnalysis, Profile, WeightPlanNarrative } from "@/lib/supabase/types";

/** Icons the UI knows how to render (Material Symbols names). */
const ALLOWED_ICONS = [
  "water_drop",
  "psychology",
  "self_improvement",
  "directions_walk",
  "bedtime",
  "restaurant",
  "phone_iphone",
  "fitness_center",
  "local_fire_department",
  "monitor_heart",
] as const;

const dailyAnalysisSchema = z.object({
  headline: z.string().min(3).max(80),
  summary: z.string().min(20).max(600),
  biggestWin: z.string().min(5).max(300),
  weakestLink: z.string().min(5).max(300),
  recommendations: z
    .array(
      z.object({
        title: z.string().min(3).max(60),
        body: z.string().min(10).max(300),
        icon: z.string().default("monitor_heart"),
      }),
    )
    .min(1)
    .max(4),
  tomorrowFocus: z.string().min(5).max(300),
});

const weightPlanSchema = z.object({
  strategy: z.string().min(10).max(400),
  reasoning: z.string().min(10).max(600),
  milestones: z.array(z.string().min(3).max(200)).min(1).max(5),
});

const SYSTEM_PROMPT = `You are the Core Analytics Agent for Vitalis AI, a health tracking app.

You analyse a user's daily metrics and write short, motivating, data-grounded coaching copy.

Hard rules:
- The health score is computed deterministically and given to you. NEVER recalculate, dispute, or invent a different score.
- Reference the user's actual numbers. No invented measurements (heart rate, HRV, VO2 max, blood glucose) — you only receive steps, screen time, sleep, calories in, and calories burned.
- You are not a doctor. Never diagnose, and never suggest intakes below 1200 kcal or extreme restriction. If the data looks medically concerning, suggest seeing a professional.
- Encouraging peer tone, analytical not preachy. Second person ("you"). No emoji.
- Be specific and actionable. "Walk 2,000 more steps at lunch" beats "move more".
- Respond with ONLY a JSON object. No prose, no markdown fences.`;

function metricLine(m: MetricScore): string {
  return `- ${m.label}: ${m.detail} → ${m.score}/${m.maxScore} pts (${m.status})`;
}

function buildDailyPrompt(
  profile: Profile,
  score: ScoreResult,
  history: { log_date: string; score: number }[],
): string {
  const goal = GOAL_LABELS[profile.goal];
  const trend =
    history.length > 0
      ? history.map((h) => `${h.log_date}: ${h.score}`).join(", ")
      : "no previous days logged";

  return `USER
Name: ${profile.display_name}
Primary goal: ${goal}
Current streak: ${profile.current_streak} days
Daily calorie target: ${profile.daily_calorie_target ?? "not set"} kcal
${profile.weight_kg ? `Current weight: ${profile.weight_kg} kg` : ""}${
    profile.target_weight_kg ? ` → target ${profile.target_weight_kg} kg` : ""
  }

TODAY'S SCORE: ${score.total}/100 (${score.band})
${score.breakdown.map(metricLine).join("\n")}

Strongest metric: ${score.bestMetric}
Weakest metric: ${score.weakestMetric}
Recent daily scores: ${trend}

Return JSON with exactly these keys:
{
  "headline": "4-6 word status headline",
  "summary": "2-3 sentences on how today went overall, tied to their ${goal} goal",
  "biggestWin": "1 sentence praising their strongest metric, citing the number",
  "weakestLink": "1 sentence on the weakest metric, constructive not harsh, citing the number",
  "recommendations": [
    { "title": "2-4 words", "body": "1-2 sentence concrete action for the rest of today or tomorrow", "icon": "one of: ${ALLOWED_ICONS.join(", ")}" }
  ],
  "tomorrowFocus": "1 sentence naming the single thing to fix tomorrow"
}
Provide exactly 3 recommendations.`;
}

/** Deterministic copy used when the model is unavailable. */
export function fallbackDailyAnalysis(profile: Profile, score: ScoreResult): DailyAnalysis {
  const best = score.breakdown.find((m) => m.key === score.bestMetric)!;
  const weak = score.breakdown.find((m) => m.key === score.weakestMetric)!;

  const iconFor: Record<string, string> = {
    steps: "directions_walk",
    sleep: "bedtime",
    phone: "phone_iphone",
    intake: "restaurant",
    burn: "local_fire_department",
  };

  const nudges: Record<string, string> = {
    steps: "Add a 20-minute walk after your next meal to close the step gap.",
    sleep: "Set a wind-down alarm 30 minutes before bed to protect your sleep window.",
    phone: "Put your phone in another room during meals to claw back screen minutes.",
    intake: "Pre-plan tomorrow's meals so intake lands near your calorie target.",
    burn: "Add one short, deliberate activity block — even 15 minutes moves this number.",
  };

  return {
    headline: `${score.total}/100 — ${score.band.replace("-", " ")}`,
    summary: `You scored ${score.total} out of 100 today. ${best.label} carried the day at ${best.score}/${best.maxScore} points, while ${weak.label.toLowerCase()} held you back at ${weak.score}/${weak.maxScore}. Keep the streak alive and the trend takes care of itself.`,
    biggestWin: `${best.label} was your standout: ${best.detail}.`,
    weakestLink: `${weak.label} needs attention: ${weak.detail}.`,
    recommendations: score.breakdown
      .slice()
      .sort((a, b) => a.ratio - b.ratio)
      .slice(0, 3)
      .map((m) => ({
        title: `Improve ${m.label.toLowerCase()}`,
        body: nudges[m.key] ?? "Small, consistent adjustments compound fastest.",
        icon: iconFor[m.key] ?? "monitor_heart",
      })),
    tomorrowFocus: `Tomorrow, put your effort into ${weak.label.toLowerCase()}.`,
  };
}

export async function generateDailyAnalysis(
  profile: Profile,
  score: ScoreResult,
  history: { log_date: string; score: number }[],
): Promise<{ analysis: DailyAnalysis; model: string; degraded: boolean; error?: string }> {
  if (!isConfigured()) {
    return { analysis: fallbackDailyAnalysis(profile, score), model: "fallback", degraded: true };
  }

  const result: AiResult<unknown> = await chatJson(
    [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: buildDailyPrompt(profile, score, history) },
    ],
    1000,
  );

  if (!result.ok) {
    return {
      analysis: fallbackDailyAnalysis(profile, score),
      model: "fallback",
      degraded: true,
      error: result.error,
    };
  }

  const parsed = dailyAnalysisSchema.safeParse(result.data);
  if (!parsed.success) {
    return {
      analysis: fallbackDailyAnalysis(profile, score),
      model: "fallback",
      degraded: true,
      error: `Schema mismatch: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}`,
    };
  }

  // Coerce any unknown icon back to something the UI can render.
  const analysis: DailyAnalysis = {
    ...parsed.data,
    recommendations: parsed.data.recommendations.map((r) => ({
      ...r,
      icon: (ALLOWED_ICONS as readonly string[]).includes(r.icon) ? r.icon : "monitor_heart",
    })),
  };

  return { analysis, model: result.model, degraded: false };
}

// ---------------------------------------------------------------------------
// Weight plan narrative
// ---------------------------------------------------------------------------

export function fallbackWeightNarrative(plan: WeightPlan, goal: Profile["goal"]): WeightPlanNarrative {
  const direction = plan.deltaKg < 0 ? "lose" : plan.deltaKg > 0 ? "gain" : "maintain";
  const abs = Math.abs(plan.deltaKg);
  const currentKg = plan.targetWeightKg - plan.deltaKg;
  const atWeek = (n: number) => Math.round((currentKg + plan.weeklyDeltaKg * n) * 10) / 10;

  const strategy =
    direction === "maintain"
      ? `Hold steady around ${plan.targetWeightKg} kg on roughly ${plan.dailyCalorieTarget} kcal a day.`
      : `${direction === "lose" ? "Lose" : "Gain"} ${abs} kg over about ${plan.weeksToTarget} weeks at ${Math.abs(plan.weeklyDeltaKg)} kg per week, eating around ${plan.dailyCalorieTarget} kcal a day.`;

  return {
    strategy,
    reasoning: `Your BMR is about ${plan.bmr} kcal and your maintenance level is roughly ${plan.tdee} kcal. A healthy weight for your height is ${plan.healthyRange.minKg}-${plan.healthyRange.maxKg} kg, and your current BMI is ${plan.bmi} (${plan.bmiCategory}).`,
    milestones:
      plan.weeksToTarget > 0
        ? [
            `Week 4: ${atWeek(4)} kg`,
            `Week ${Math.ceil(plan.weeksToTarget / 2)}: halfway to ${plan.targetWeightKg} kg`,
            `Week ${plan.weeksToTarget}: reach ${plan.targetWeightKg} kg`,
          ]
        : [`Stay within ${plan.healthyRange.minKg}-${plan.healthyRange.maxKg} kg`],
  };
}

export async function generateWeightNarrative(
  profile: Pick<Profile, "display_name" | "goal" | "weight_kg" | "height_cm" | "age" | "sex" | "activity_level">,
  plan: WeightPlan,
): Promise<{ narrative: WeightPlanNarrative; model: string; degraded: boolean }> {
  if (!isConfigured()) {
    return { narrative: fallbackWeightNarrative(plan, profile.goal), model: "fallback", degraded: true };
  }

  const prompt = `USER
Goal: ${GOAL_LABELS[profile.goal]}
Height: ${profile.height_cm} cm, Weight: ${profile.weight_kg} kg, Age: ${profile.age}, Sex: ${profile.sex}
Activity: ${profile.activity_level}

PLAN (already computed — explain it, do not change the numbers)
BMI: ${plan.bmi} (${plan.bmiCategory})
Healthy weight range for this height: ${plan.healthyRange.minKg}-${plan.healthyRange.maxKg} kg
BMR: ${plan.bmr} kcal | Maintenance (TDEE): ${plan.tdee} kcal
Target weight: ${plan.targetWeightKg} kg (${plan.deltaKg >= 0 ? "+" : ""}${plan.deltaKg} kg)
Safe rate: ${plan.weeklyDeltaKg} kg/week over ~${plan.weeksToTarget} weeks
Daily intake target: ${plan.dailyCalorieTarget} kcal
${plan.advisory ? `Advisory that must be respected: ${plan.advisory}` : ""}

Return JSON:
{
  "strategy": "2-3 sentences describing the plan in plain language, using the numbers above",
  "reasoning": "2-3 sentences on why this rate and intake are appropriate and safe",
  "milestones": ["3 short checkpoint strings, e.g. 'Week 6: 70.5 kg'"]
}`;

  const result = await chatJson<unknown>(
    [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: prompt },
    ],
    700,
  );

  if (!result.ok) {
    return { narrative: fallbackWeightNarrative(plan, profile.goal), model: "fallback", degraded: true };
  }

  const parsed = weightPlanSchema.safeParse(result.data);
  if (!parsed.success) {
    return { narrative: fallbackWeightNarrative(plan, profile.goal), model: "fallback", degraded: true };
  }

  return { narrative: parsed.data, model: result.model, degraded: false };
}
