import { describe, expect, it } from "vitest";

import {
  DEFAULT_TARGETS,
  METRIC_WEIGHTS,
  bandFor,
  calculateScore,
  calculateStreak,
  type DailyMetrics,
} from "./scoring";

const perfect: DailyMetrics = {
  steps: 10_000,
  phoneMinutes: 90,
  sleepMinutes: 480,
  caloriesIn: 2_000,
  caloriesOut: 400,
};

const get = (metrics: DailyMetrics, key: string) =>
  calculateScore(metrics).breakdown.find((m) => m.key === key)!;

describe("calculateScore", () => {
  it("awards 100 for a day that hits every target", () => {
    expect(calculateScore(perfect).total).toBe(100);
  });

  it("weights sum to 100", () => {
    expect(Object.values(METRIC_WEIGHTS).reduce((a, b) => a + b, 0)).toBe(100);
  });

  it("total always equals the sum of the visible breakdown", () => {
    const result = calculateScore({
      steps: 6_432,
      phoneMinutes: 252,
      sleepMinutes: 405,
      caloriesIn: 1_740,
      caloriesOut: 260,
    });
    expect(result.total).toBe(result.breakdown.reduce((sum, m) => sum + m.score, 0));
  });

  it("scores an empty day at zero", () => {
    const result = calculateScore({
      steps: 0,
      phoneMinutes: 0,
      sleepMinutes: 0,
      caloriesIn: 0,
      caloriesOut: 0,
    });
    // Screen time is the one metric where zero is perfect.
    expect(result.total).toBe(METRIC_WEIGHTS.phone);
  });

  it("caps steps at the goal rather than rewarding overshoot", () => {
    const atGoal = get({ ...perfect, steps: 10_000 }, "steps").score;
    const double = get({ ...perfect, steps: 20_000 }, "steps").score;
    expect(atGoal).toBe(METRIC_WEIGHTS.steps);
    expect(double).toBe(METRIC_WEIGHTS.steps);
  });

  it("treats sleep as a band, penalising both under- and over-sleeping", () => {
    const inBand = get({ ...perfect, sleepMinutes: 480 }, "sleep").score;
    const short = get({ ...perfect, sleepMinutes: 300 }, "sleep").score;
    const long = get({ ...perfect, sleepMinutes: 660 }, "sleep").score;

    expect(inBand).toBe(METRIC_WEIGHTS.sleep);
    expect(short).toBeLessThan(inBand);
    expect(long).toBeLessThan(inBand);
  });

  it("gives full marks for screen time at or under budget, and decays past it", () => {
    expect(get({ ...perfect, phoneMinutes: 0 }, "phone").score).toBe(METRIC_WEIGHTS.phone);
    expect(get({ ...perfect, phoneMinutes: 120 }, "phone").score).toBe(METRIC_WEIGHTS.phone);
    expect(get({ ...perfect, phoneMinutes: 240 }, "phone").score).toBeLessThan(METRIC_WEIGHTS.phone);
    expect(get({ ...perfect, phoneMinutes: 360 }, "phone").score).toBe(0);
  });

  it("penalises undereating as well as overeating", () => {
    const onTarget = get({ ...perfect, caloriesIn: 2_000 }, "intake").score;
    const over = get({ ...perfect, caloriesIn: 2_600 }, "intake").score;
    const under = get({ ...perfect, caloriesIn: 1_400 }, "intake").score;

    expect(onTarget).toBe(METRIC_WEIGHTS.intake);
    expect(over).toBeLessThan(onTarget);
    expect(under).toBeLessThan(onTarget);
    // Symmetric deviation should be scored symmetrically.
    expect(over).toBe(under);
  });

  it("does not reward an unlogged intake as a perfect deficit", () => {
    const metric = get({ ...perfect, caloriesIn: 0 }, "intake");
    expect(metric.score).toBe(0);
    expect(metric.detail).toMatch(/no intake/i);
  });

  it("honours per-user targets over the defaults", () => {
    const result = calculateScore({ ...perfect, steps: 7_000 }, { stepGoal: 7_000 });
    expect(result.breakdown.find((m) => m.key === "steps")!.score).toBe(METRIC_WEIGHTS.steps);
  });

  it("identifies the best and weakest metrics", () => {
    const result = calculateScore({
      steps: 10_000, // perfect
      phoneMinutes: 600, // terrible
      sleepMinutes: 480,
      caloriesIn: 2_000,
      caloriesOut: 400,
    });
    expect(result.weakestMetric).toBe("phone");
    expect(["steps", "sleep", "intake", "burn"]).toContain(result.bestMetric);
  });

  it("clamps hostile input instead of producing NaN", () => {
    const result = calculateScore({
      steps: Number.NaN,
      phoneMinutes: -50,
      sleepMinutes: Number.POSITIVE_INFINITY,
      caloriesIn: -1,
      caloriesOut: Number.NaN,
    });
    expect(Number.isFinite(result.total)).toBe(true);
    expect(result.total).toBeGreaterThanOrEqual(0);
    expect(result.total).toBeLessThanOrEqual(100);
  });

  it("never exceeds the 0-100 range", () => {
    const huge = calculateScore({
      steps: 999_999,
      phoneMinutes: 0,
      sleepMinutes: 480,
      caloriesIn: DEFAULT_TARGETS.calorieTarget,
      caloriesOut: 999_999,
    });
    expect(huge.total).toBeLessThanOrEqual(100);
  });
});

describe("bandFor", () => {
  it("maps scores onto the right band", () => {
    expect(bandFor(95)).toBe("peak");
    expect(bandFor(80)).toBe("strong");
    expect(bandFor(65)).toBe("steady");
    expect(bandFor(45)).toBe("recovering");
    expect(bandFor(10)).toBe("at-risk");
  });
});

describe("calculateStreak", () => {
  const today = new Date("2026-07-29T12:00:00Z");

  it("returns 0 with no logs", () => {
    expect(calculateStreak([], today)).toBe(0);
  });

  it("counts consecutive days ending today", () => {
    expect(calculateStreak(["2026-07-29", "2026-07-28", "2026-07-27"], today)).toBe(3);
  });

  it("keeps the streak alive when today is not logged yet", () => {
    expect(calculateStreak(["2026-07-28", "2026-07-27"], today)).toBe(2);
  });

  it("breaks once a day is missed", () => {
    expect(calculateStreak(["2026-07-29", "2026-07-27", "2026-07-26"], today)).toBe(1);
  });

  it("returns 0 when the most recent log is too old", () => {
    expect(calculateStreak(["2026-07-20"], today)).toBe(0);
  });

  it("ignores unordered input", () => {
    expect(calculateStreak(["2026-07-27", "2026-07-29", "2026-07-28"], today)).toBe(3);
  });
});
