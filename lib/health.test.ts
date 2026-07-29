import { describe, expect, it } from "vitest";

import {
  buildWeightPlan,
  calculateBmi,
  calculateBmr,
  calculateTdee,
  bmiCategory,
  healthyWeightRange,
  targetsFromPlan,
  type Biometrics,
} from "./health";

const base: Biometrics = {
  heightCm: 175,
  weightKg: 72.5,
  age: 30,
  sex: "male",
  activityLevel: "moderate",
  goal: "maintain",
};

describe("BMI", () => {
  it("computes BMI from height and weight", () => {
    expect(calculateBmi(72.5, 175)).toBe(23.7);
  });

  it("does not divide by zero on a missing height", () => {
    expect(calculateBmi(70, 0)).toBe(0);
  });

  it("classifies the standard bands", () => {
    expect(bmiCategory(17)).toBe("underweight");
    expect(bmiCategory(22)).toBe("healthy");
    expect(bmiCategory(27)).toBe("overweight");
    expect(bmiCategory(33)).toBe("obese");
  });

  it("derives a healthy weight window for a height", () => {
    const range = healthyWeightRange(175);
    expect(range.minKg).toBeCloseTo(56.7, 1);
    expect(range.maxKg).toBeCloseTo(76.3, 1);
  });
});

describe("Mifflin-St Jeor", () => {
  it("matches the published formula for men", () => {
    // 10*72.5 + 6.25*175 - 5*30 + 5 = 1673.75 -> 1674
    expect(calculateBmr({ weightKg: 72.5, heightCm: 175, age: 30, sex: "male" })).toBe(1674);
  });

  it("matches the published formula for women", () => {
    // 10*60 + 6.25*165 - 5*30 - 161 = 1320.25 -> 1320
    expect(calculateBmr({ weightKg: 60, heightCm: 165, age: 30, sex: "female" })).toBe(1320);
  });

  it("uses the midpoint constant when sex is unspecified", () => {
    const male = calculateBmr({ ...base, sex: "male" });
    const female = calculateBmr({ ...base, sex: "female" });
    const unspecified = calculateBmr({ ...base, sex: "unspecified" });
    expect(unspecified).toBeLessThan(male);
    expect(unspecified).toBeGreaterThan(female);
  });

  it("scales TDEE by activity level", () => {
    expect(calculateTdee(1674, "sedentary")).toBe(2009);
    expect(calculateTdee(1674, "very_active")).toBe(3181);
  });
});

describe("buildWeightPlan", () => {
  it("plans a safe deficit for weight loss", () => {
    const plan = buildWeightPlan({ ...base, weightKg: 95, goal: "lose" });

    expect(plan.deltaKg).toBeLessThan(0);
    expect(plan.weeklyDeltaKg).toBeLessThan(0);
    // Never faster than 1 kg/week.
    expect(Math.abs(plan.weeklyDeltaKg)).toBeLessThanOrEqual(1);
    expect(plan.dailyCalorieTarget).toBeLessThan(plan.tdee);
    expect(plan.weeksToTarget).toBeGreaterThan(0);
  });

  it("never targets a weight below the healthy range", () => {
    const plan = buildWeightPlan({ ...base, weightKg: 95, goal: "lose" });
    expect(plan.targetWeightKg).toBeGreaterThanOrEqual(plan.healthyRange.minKg);
  });

  it("plans a modest surplus for muscle gain", () => {
    const plan = buildWeightPlan({ ...base, goal: "gain" });
    expect(plan.deltaKg).toBeGreaterThan(0);
    expect(plan.weeklyDeltaKg).toBe(0.25);
    expect(plan.dailyCalorieTarget).toBeGreaterThan(plan.tdee);
  });

  it("holds steady for a maintain goal", () => {
    const plan = buildWeightPlan({ ...base, goal: "maintain" });
    expect(plan.deltaKg).toBe(0);
    expect(plan.weeksToTarget).toBe(0);
    expect(plan.dailyCalorieTarget).toBe(plan.tdee);
  });

  it("refuses a deficit for an underweight user and says why", () => {
    const plan = buildWeightPlan({ ...base, weightKg: 48, goal: "lose" });
    expect(plan.bmiCategory).toBe("underweight");
    expect(plan.advisory).toMatch(/below the healthy range/i);
    expect(plan.deltaKg).toBe(0);
    expect(plan.dailyCalorieTarget).toBeGreaterThanOrEqual(plan.tdee);
  });

  it("refuses a bulk for an obese user and says why", () => {
    const plan = buildWeightPlan({ ...base, weightKg: 120, goal: "gain" });
    expect(plan.bmiCategory).toBe("obese");
    expect(plan.advisory).toMatch(/obese range/i);
    expect(plan.deltaKg).toBe(0);
  });

  it("clamps intake to the minimum safe floor", () => {
    // A small, sedentary person on an aggressive deficit would otherwise
    // arithmetic their way below 1200 kcal.
    const plan = buildWeightPlan({
      heightCm: 150,
      weightKg: 45,
      age: 70,
      sex: "female",
      activityLevel: "sedentary",
      goal: "lose",
    });
    expect(plan.dailyCalorieTarget).toBeGreaterThanOrEqual(1200);
  });

  it("never returns an intake below 1200 kcal for any input", () => {
    const cases: Biometrics[] = [
      { heightCm: 145, weightKg: 40, age: 80, sex: "female", activityLevel: "sedentary", goal: "lose" },
      { heightCm: 200, weightKg: 180, age: 20, sex: "male", activityLevel: "very_active", goal: "lose" },
      { heightCm: 160, weightKg: 90, age: 45, sex: "unspecified", activityLevel: "light", goal: "lose" },
    ];
    for (const c of cases) {
      expect(buildWeightPlan(c).dailyCalorieTarget).toBeGreaterThanOrEqual(1200);
    }
  });
});

describe("targetsFromPlan", () => {
  it("passes the calorie target through and varies effort by goal", () => {
    const plan = buildWeightPlan({ ...base, goal: "lose" });
    const lose = targetsFromPlan(plan, "lose");
    const gain = targetsFromPlan(plan, "gain");

    expect(lose.calorieTarget).toBe(plan.dailyCalorieTarget);
    expect(lose.stepGoal!).toBeGreaterThan(gain.stepGoal!);
    expect(lose.burnTarget!).toBeGreaterThan(gain.burnTarget!);
  });
});
