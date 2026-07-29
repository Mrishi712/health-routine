import { NextResponse } from "next/server";
import { z } from "zod";

import { createClient } from "@/lib/supabase/server";
import { buildWeightPlan, targetsFromPlan } from "@/lib/health";
import { generateWeightNarrative } from "@/lib/ai/analysis";
import type { Profile } from "@/lib/supabase/types";

const planSchema = z.object({
  heightCm: z.number().min(90).max(250),
  weightKg: z.number().min(25).max(400),
  age: z.number().int().min(13).max(120),
  sex: z.enum(["male", "female", "unspecified"]),
  activityLevel: z.enum(["sedentary", "light", "moderate", "active", "very_active"]),
  goal: z.enum(["lose", "gain", "maintain"]),
  displayName: z.string().min(1).max(60).optional(),
  /** When false, compute and return the plan without writing it to the profile. */
  persist: z.boolean().default(true),
});

/**
 * Builds the weight plan from biometrics and, by default, saves the derived
 * targets to the profile so scoring picks them up.
 *
 * The numbers come from lib/health.ts; the AI only writes the narrative around
 * them, and never sees a chance to invent a target weight or calorie floor.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = planSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid biometrics", issues: parsed.error.flatten().fieldErrors },
      { status: 422 },
    );
  }

  const input = parsed.data;
  const plan = buildWeightPlan({
    heightCm: input.heightCm,
    weightKg: input.weightKg,
    age: input.age,
    sex: input.sex,
    activityLevel: input.activityLevel,
    goal: input.goal,
  });

  const { narrative, degraded } = await generateWeightNarrative(
    {
      display_name: input.displayName ?? "Athlete",
      goal: input.goal,
      weight_kg: input.weightKg,
      height_cm: input.heightCm,
      age: input.age,
      sex: input.sex,
      activity_level: input.activityLevel,
    },
    plan,
  );

  if (input.persist) {
    const derived = targetsFromPlan(plan, input.goal);

    const update: Partial<Profile> = {
      height_cm: input.heightCm,
      weight_kg: input.weightKg,
      age: input.age,
      sex: input.sex,
      activity_level: input.activityLevel,
      goal: input.goal,
      target_weight_kg: plan.targetWeightKg,
      daily_calorie_target: derived.calorieTarget,
      step_goal: derived.stepGoal,
      burn_target: derived.burnTarget,
      onboarded: true,
    };
    if (input.displayName) update.display_name = input.displayName;

    const { error } = await supabase.from("profiles").update(update).eq("id", user.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    // Keep a copy of the narrative; this kind is exempt from the daily quota.
    await supabase.from("ai_analyses").insert({
      user_id: user.id,
      kind: "weight_plan",
      content: { plan, narrative },
    });
  }

  return NextResponse.json({ plan, narrative, degraded });
}
