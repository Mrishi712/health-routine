/**
 * Body-composition maths. Everything here is deterministic and clinically
 * conventional (Mifflin-St Jeor + standard BMI bands) so the AI is never the
 * thing deciding how much weight someone should lose - it only narrates the
 * plan this module computes, inside guard rails this module enforces.
 */

import type { Goal, ScoringTargets } from "./scoring";

export type Sex = "male" | "female" | "unspecified";

export type ActivityLevel = "sedentary" | "light" | "moderate" | "active" | "very_active";

export const ACTIVITY_FACTORS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

export const ACTIVITY_LABELS: Record<ActivityLevel, string> = {
  sedentary: "Sedentary — desk job, little exercise",
  light: "Light — exercise 1-3 days a week",
  moderate: "Moderate — exercise 3-5 days a week",
  active: "Active — exercise 6-7 days a week",
  very_active: "Very active — physical job or twice-daily training",
};

export interface Biometrics {
  heightCm: number;
  weightKg: number;
  age: number;
  sex: Sex;
  activityLevel: ActivityLevel;
  goal: Goal;
}

export interface WeightPlan {
  bmi: number;
  bmiCategory: BmiCategory;
  bmr: number;
  tdee: number;
  /** Healthy weight window for this height (BMI 18.5-24.9). */
  healthyRange: { minKg: number; maxKg: number };
  targetWeightKg: number;
  /** Signed kg to move: negative means lose. */
  deltaKg: number;
  /** Signed kg per week at the recommended safe rate. */
  weeklyDeltaKg: number;
  weeksToTarget: number;
  /** Daily intake to hit the plan, after safety clamping. */
  dailyCalorieTarget: number;
  /** True when the raw target was raised to the minimum-safe intake floor. */
  calorieFloorApplied: boolean;
  /** True when the requested goal conflicts with the user's healthy range. */
  advisory: string | null;
}

export type BmiCategory = "underweight" | "healthy" | "overweight" | "obese";

/** 1 kg of body mass ~= 7700 kcal. */
const KCAL_PER_KG = 7700;

/** Never recommend an intake below these, regardless of the arithmetic. */
const MIN_INTAKE: Record<Sex, number> = {
  male: 1500,
  female: 1200,
  unspecified: 1300,
};

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const round1 = (v: number) => Math.round(v * 10) / 10;
/**
 * Weekly rates live at two decimal places (lean gain is 0.25 kg/week), so they
 * must not go through round1 — that would report 0.3 while the timeline below
 * is still computed from 0.25.
 */
const round2 = (v: number) => Math.round(v * 100) / 100;

export function calculateBmi(weightKg: number, heightCm: number): number {
  if (heightCm <= 0) return 0;
  const m = heightCm / 100;
  return round1(weightKg / (m * m));
}

export function bmiCategory(bmi: number): BmiCategory {
  if (bmi < 18.5) return "underweight";
  if (bmi < 25) return "healthy";
  if (bmi < 30) return "overweight";
  return "obese";
}

/** Mifflin-St Jeor. Unspecified sex uses the midpoint of the two constants. */
export function calculateBmr(b: Pick<Biometrics, "weightKg" | "heightCm" | "age" | "sex">): number {
  const base = 10 * b.weightKg + 6.25 * b.heightCm - 5 * b.age;
  const offset = b.sex === "male" ? 5 : b.sex === "female" ? -161 : -78;
  return Math.max(0, Math.round(base + offset));
}

export function calculateTdee(bmr: number, activityLevel: ActivityLevel): number {
  return Math.round(bmr * ACTIVITY_FACTORS[activityLevel]);
}

export function healthyWeightRange(heightCm: number): { minKg: number; maxKg: number } {
  const m = heightCm / 100;
  return { minKg: round1(18.5 * m * m), maxKg: round1(24.9 * m * m) };
}

/**
 * Chooses a target weight that respects both the user's stated goal and their
 * healthy BMI band. A user who asks to lose weight while already underweight
 * gets an advisory and a maintenance plan rather than a deficit.
 */
export function buildWeightPlan(b: Biometrics): WeightPlan {
  const bmi = calculateBmi(b.weightKg, b.heightCm);
  const category = bmiCategory(bmi);
  const bmr = calculateBmr(b);
  const tdee = calculateTdee(bmr, b.activityLevel);
  const healthyRange = healthyWeightRange(b.heightCm);
  const midpointHealthy = round1((healthyRange.minKg + healthyRange.maxKg) / 2);

  let goal = b.goal;
  let advisory: string | null = null;

  // Guard rails: refuse to plan a deficit for an underweight user, or a
  // surplus for an obese one, and say why.
  if (goal === "lose" && category === "underweight") {
    goal = "maintain";
    advisory =
      "Your BMI is already below the healthy range, so a weight-loss plan isn't advisable. This plan maintains your weight instead — please talk to a doctor or dietitian before cutting further.";
  } else if (goal === "gain" && category === "obese") {
    goal = "maintain";
    advisory =
      "Your BMI is in the obese range, so a mass-gain surplus isn't advisable without medical supervision. This plan holds your weight steady while you build activity.";
  }

  let targetWeightKg: number;
  let weeklyRate: number; // kg/week, unsigned

  if (goal === "lose") {
    // Aim for the healthy midpoint, but never target below the healthy floor.
    targetWeightKg = clamp(midpointHealthy, healthyRange.minKg, b.weightKg);
    // 0.75% of bodyweight per week, capped into the safe 0.25-1.0 kg/wk band.
    weeklyRate = clamp(round2(b.weightKg * 0.0075), 0.25, 1.0);
  } else if (goal === "gain") {
    // Underweight users climb to the healthy floor; everyone else adds lean mass.
    targetWeightKg =
      category === "underweight" ? round1(Math.max(healthyRange.minKg, b.weightKg + 2)) : round1(b.weightKg + 4);
    // Lean gain is slow; faster is mostly fat.
    weeklyRate = 0.25;
  } else {
    targetWeightKg = round1(b.weightKg);
    weeklyRate = 0;
  }

  const deltaKg = round1(targetWeightKg - b.weightKg);
  const direction = Math.sign(deltaKg);
  const weeklyDeltaKg = round2(direction * weeklyRate);
  const weeksToTarget = weeklyRate > 0 ? Math.ceil(Math.abs(deltaKg) / weeklyRate) : 0;

  // Daily calorie delta implied by the weekly rate.
  const dailyDelta = (weeklyDeltaKg * KCAL_PER_KG) / 7;
  const rawTarget = Math.round(tdee + dailyDelta);
  const floor = MIN_INTAKE[b.sex];
  const dailyCalorieTarget = Math.max(rawTarget, floor);

  return {
    bmi,
    bmiCategory: category,
    bmr,
    tdee,
    healthyRange,
    targetWeightKg,
    deltaKg,
    weeklyDeltaKg,
    weeksToTarget,
    dailyCalorieTarget,
    calorieFloorApplied: dailyCalorieTarget > rawTarget,
    advisory,
  };
}

/**
 * Turns a profile into the per-user scoring targets. Goal shifts both the
 * intake target and how hard the user is expected to move.
 */
export function targetsFromPlan(plan: WeightPlan, goal: Goal): Partial<ScoringTargets> {
  const burnTarget = goal === "lose" ? 500 : goal === "gain" ? 300 : 400;
  const stepGoal = goal === "lose" ? 10_000 : goal === "gain" ? 7_000 : 8_000;

  return {
    calorieTarget: plan.dailyCalorieTarget,
    burnTarget,
    stepGoal,
  };
}

export const GOAL_LABELS: Record<Goal, string> = {
  lose: "Weight Loss",
  gain: "Muscle Gain",
  maintain: "Stay Healthy",
};

export const GOAL_COPY: Record<Goal, { title: string; description: string; icon: string }> = {
  lose: {
    title: "Weight Loss",
    description: "Burn fat while maintaining lean muscle mass through metabolic optimization.",
    icon: "trending_down",
  },
  gain: {
    title: "Muscle Gain",
    description: "Focus on hypertrophy and strength metrics with precision nutritional timing.",
    icon: "fitness_center",
  },
  maintain: {
    title: "Stay Healthy",
    description: "Longevity-focused approach prioritizing heart health and daily energy levels.",
    icon: "favorite",
  },
};
