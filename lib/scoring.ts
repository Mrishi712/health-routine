/**
 * Vitalis AI scoring engine.
 *
 * Deterministic, pure, and dependency-free: the same inputs always produce the
 * same 0-100 score. The AI layer never computes the score, it only explains it,
 * which keeps the leaderboard fair and the numbers reproducible.
 */

export type Goal = "lose" | "gain" | "maintain";

export type MetricKey = "steps" | "sleep" | "phone" | "intake" | "burn";

/** Raw numbers a user logs for a single day. */
export interface DailyMetrics {
  steps: number;
  /** Screen / phone time in minutes. */
  phoneMinutes: number;
  /** Time asleep in minutes. */
  sleepMinutes: number;
  /** Calories eaten (kcal). */
  caloriesIn: number;
  /** Active calories burned through movement (kcal), excluding BMR. */
  caloriesOut: number;
}

/** Per-user targets. Derived from the profile, with sane fallbacks. */
export interface ScoringTargets {
  stepGoal: number;
  /** Screen-time budget in minutes; going over costs points. */
  phoneBudgetMinutes: number;
  sleepMinMinutes: number;
  sleepMaxMinutes: number;
  /** Daily calorie intake target (kcal), already adjusted for the user's goal. */
  calorieTarget: number;
  /** Active-burn target (kcal). */
  burnTarget: number;
}

export const DEFAULT_TARGETS: ScoringTargets = {
  stepGoal: 10_000,
  phoneBudgetMinutes: 120,
  sleepMinMinutes: 420, // 7h
  sleepMaxMinutes: 540, // 9h
  calorieTarget: 2_000,
  burnTarget: 400,
};

/** Maximum points each metric can contribute. Sums to 100. */
export const METRIC_WEIGHTS: Record<MetricKey, number> = {
  steps: 25,
  sleep: 25,
  phone: 15,
  intake: 20,
  burn: 15,
};

export type MetricStatus = "excellent" | "good" | "fair" | "poor";

export interface MetricScore {
  key: MetricKey;
  label: string;
  score: number;
  maxScore: number;
  /** 0-1 achievement ratio, useful for progress bars. */
  ratio: number;
  status: MetricStatus;
  /** Short human-readable summary, e.g. "8,432 / 10,000 steps". */
  detail: string;
}

export interface ScoreResult {
  total: number;
  breakdown: MetricScore[];
  /** Highest-scoring metric relative to its weight. */
  bestMetric: MetricKey;
  /** Lowest-scoring metric relative to its weight. */
  weakestMetric: MetricKey;
  band: ScoreBand;
}

export type ScoreBand = "peak" | "strong" | "steady" | "recovering" | "at-risk";

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Guards against NaN/Infinity/negatives sneaking in from user input. */
const safe = (value: number) => (Number.isFinite(value) && value > 0 ? value : 0);

function statusFor(ratio: number): MetricStatus {
  if (ratio >= 0.9) return "excellent";
  if (ratio >= 0.7) return "good";
  if (ratio >= 0.4) return "fair";
  return "poor";
}

/**
 * Linear falloff: returns 1 at `ideal`, 0 once the distance reaches `zeroAt`.
 */
function falloff(value: number, ideal: number, zeroAt: number): number {
  const span = Math.abs(zeroAt - ideal);
  if (span === 0) return value === ideal ? 1 : 0;
  return clamp(1 - Math.abs(value - ideal) / span, 0, 1);
}

const formatNumber = (n: number) => Math.round(n).toLocaleString("en-US");

function formatMinutes(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/** More steps is strictly better, capped at the goal. */
function scoreSteps(steps: number, t: ScoringTargets): MetricScore {
  const ratio = t.stepGoal > 0 ? clamp(safe(steps) / t.stepGoal, 0, 1) : 0;
  return {
    key: "steps",
    label: "Steps",
    score: Math.round(ratio * METRIC_WEIGHTS.steps),
    maxScore: METRIC_WEIGHTS.steps,
    ratio,
    status: statusFor(ratio),
    detail: `${formatNumber(safe(steps))} / ${formatNumber(t.stepGoal)} steps`,
  };
}

/**
 * Sleep is scored as a band, not a maximum: 7-9h is full marks, and both
 * under- and over-sleeping taper off. Undersleeping is penalised harder.
 */
function scoreSleep(sleepMinutes: number, t: ScoringTargets): MetricScore {
  const mins = safe(sleepMinutes);
  let ratio: number;

  if (mins >= t.sleepMinMinutes && mins <= t.sleepMaxMinutes) {
    ratio = 1;
  } else if (mins < t.sleepMinMinutes) {
    // Zero at 3 hours below the healthy floor (4h for a 7h floor).
    ratio = falloff(mins, t.sleepMinMinutes, t.sleepMinMinutes - 180);
  } else {
    // Oversleeping is a softer signal: zero at 3h above the ceiling.
    ratio = falloff(mins, t.sleepMaxMinutes, t.sleepMaxMinutes + 180);
  }

  return {
    key: "sleep",
    label: "Sleep",
    score: Math.round(ratio * METRIC_WEIGHTS.sleep),
    maxScore: METRIC_WEIGHTS.sleep,
    ratio,
    status: statusFor(ratio),
    detail: `${formatMinutes(mins)} slept (target ${formatMinutes(t.sleepMinMinutes)}-${formatMinutes(t.sleepMaxMinutes)})`,
  };
}

/** Inverted metric: staying at or under the budget is full marks. */
function scorePhone(phoneMinutes: number, t: ScoringTargets): MetricScore {
  const mins = safe(phoneMinutes);
  const budget = t.phoneBudgetMinutes;
  let ratio: number;

  if (mins <= budget) {
    ratio = 1;
  } else {
    // Zero once the user hits triple their budget.
    const overage = mins - budget;
    ratio = clamp(1 - overage / (budget * 2), 0, 1);
  }

  return {
    key: "phone",
    label: "Screen time",
    score: Math.round(ratio * METRIC_WEIGHTS.phone),
    maxScore: METRIC_WEIGHTS.phone,
    ratio,
    status: statusFor(ratio),
    detail: `${formatMinutes(mins)} of ${formatMinutes(budget)} budget`,
  };
}

/**
 * Intake is a two-sided target: both overeating and undereating lose points,
 * because a crash deficit is not a healthier day than a small surplus.
 */
function scoreIntake(caloriesIn: number, t: ScoringTargets): MetricScore {
  const kcal = safe(caloriesIn);
  const target = t.calorieTarget;

  // Nothing logged is a missing day, not a perfect deficit.
  if (kcal === 0) {
    return {
      key: "intake",
      label: "Calorie intake",
      score: 0,
      maxScore: METRIC_WEIGHTS.intake,
      ratio: 0,
      status: "poor",
      detail: "No intake logged",
    };
  }

  const deviation = Math.abs(kcal - target) / target;
  // Full marks within 5%, zero once 40% off target.
  const ratio = deviation <= 0.05 ? 1 : clamp(1 - (deviation - 0.05) / 0.35, 0, 1);
  const delta = Math.round(kcal - target);

  return {
    key: "intake",
    label: "Calorie intake",
    score: Math.round(ratio * METRIC_WEIGHTS.intake),
    maxScore: METRIC_WEIGHTS.intake,
    ratio,
    status: statusFor(ratio),
    detail: `${formatNumber(kcal)} kcal (${delta >= 0 ? "+" : ""}${formatNumber(delta)} vs ${formatNumber(target)})`,
  };
}

/** More active burn is better, capped at the target. */
function scoreBurn(caloriesOut: number, t: ScoringTargets): MetricScore {
  const ratio = t.burnTarget > 0 ? clamp(safe(caloriesOut) / t.burnTarget, 0, 1) : 0;
  return {
    key: "burn",
    label: "Calories burned",
    score: Math.round(ratio * METRIC_WEIGHTS.burn),
    maxScore: METRIC_WEIGHTS.burn,
    ratio,
    status: statusFor(ratio),
    detail: `${formatNumber(safe(caloriesOut))} / ${formatNumber(t.burnTarget)} kcal active`,
  };
}

export function bandFor(total: number): ScoreBand {
  if (total >= 90) return "peak";
  if (total >= 75) return "strong";
  if (total >= 60) return "steady";
  if (total >= 40) return "recovering";
  return "at-risk";
}

export const BAND_COPY: Record<ScoreBand, { title: string; chip: string }> = {
  peak: { title: "Peak Performance State", chip: "Fully optimised" },
  strong: { title: "High Performance State", chip: "Optimizing recovery" },
  steady: { title: "Steady Progress", chip: "On track" },
  recovering: { title: "Recovery Needed", chip: "Rebuilding" },
  "at-risk": { title: "Needs Attention", chip: "Off target" },
};

/**
 * Scores one day's metrics. Total is the sum of the rounded per-metric scores,
 * so the number on the ring always equals the breakdown the user can see.
 */
export function calculateScore(metrics: DailyMetrics, targets: Partial<ScoringTargets> = {}): ScoreResult {
  const t: ScoringTargets = { ...DEFAULT_TARGETS, ...targets };

  const breakdown: MetricScore[] = [
    scoreSteps(metrics.steps, t),
    scoreSleep(metrics.sleepMinutes, t),
    scorePhone(metrics.phoneMinutes, t),
    scoreIntake(metrics.caloriesIn, t),
    scoreBurn(metrics.caloriesOut, t),
  ];

  const total = clamp(
    breakdown.reduce((sum, m) => sum + m.score, 0),
    0,
    100,
  );

  const sorted = [...breakdown].sort((a, b) => b.ratio - a.ratio);

  return {
    total,
    breakdown,
    bestMetric: sorted[0].key,
    weakestMetric: sorted[sorted.length - 1].key,
    band: bandFor(total),
  };
}

/**
 * Counts consecutive logged days ending today (or yesterday, so the streak
 * survives until the user logs). `dates` are ISO `YYYY-MM-DD` strings.
 */
export function calculateStreak(dates: string[], today = new Date()): number {
  if (dates.length === 0) return 0;

  const logged = new Set(dates);
  const cursor = new Date(`${toISODate(today)}T00:00:00Z`);

  // Allow today to be unlogged without breaking an active streak.
  if (!logged.has(toISODate(cursor))) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
    if (!logged.has(toISODate(cursor))) return 0;
  }

  let streak = 0;
  while (logged.has(toISODate(cursor))) {
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}

export function toISODate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
