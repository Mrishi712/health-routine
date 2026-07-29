"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import {
  ACTIVITY_LABELS,
  GOAL_COPY,
  buildWeightPlan,
  type ActivityLevel,
  type Sex,
  type WeightPlan,
} from "@/lib/health";
import type { Goal } from "@/lib/scoring";
import type { Profile, WeightPlanNarrative } from "@/lib/supabase/types";

const STEPS = ["Biometrics", "Primary Goal", "Confirmation"] as const;

const KG_PER_LB = 0.453592;
const CM_PER_IN = 2.54;

export function OnboardingWizard({ profile }: { profile: Profile }) {
  const router = useRouter();

  const [step, setStep] = useState(0);
  const [heightCm, setHeightCm] = useState<number | "">(profile.height_cm ?? 175);
  const [weightKg, setWeightKg] = useState<number | "">(profile.weight_kg ?? 72.5);
  const [age, setAge] = useState<number | "">(profile.age ?? 30);
  const [sex, setSex] = useState<Sex>(profile.sex);
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>(profile.activity_level);
  const [goal, setGoal] = useState<Goal>(profile.goal);
  const [metricHeight, setMetricHeight] = useState(true);
  const [metricWeight, setMetricWeight] = useState(true);

  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ plan: WeightPlan; narrative: WeightPlanNarrative; degraded: boolean } | null>(
    null,
  );

  const complete = heightCm !== "" && weightKg !== "" && age !== "";

  /** Live client-side preview, using the exact same maths the server runs. */
  const preview = useMemo(() => {
    if (!complete) return null;
    return buildWeightPlan({
      heightCm: Number(heightCm),
      weightKg: Number(weightKg),
      age: Number(age),
      sex,
      activityLevel,
      goal,
    });
  }, [complete, heightCm, weightKg, age, sex, activityLevel, goal]);

  async function handleSubmit() {
    if (!complete) return;
    setPending(true);
    setError(null);

    try {
      const res = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          heightCm: Number(heightCm),
          weightKg: Number(weightKg),
          age: Number(age),
          sex,
          activityLevel,
          goal,
          persist: true,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not build your plan.");
        setPending(false);
        return;
      }

      setResult({ plan: data.plan, narrative: data.narrative, degraded: data.degraded });
      setStep(2);
    } catch {
      setError("Network error — please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="grid gap-gutter lg:grid-cols-[1fr_400px]">
      {/* ---------------------------------------------------------------- */}
      {/* Form column                                                       */}
      {/* ---------------------------------------------------------------- */}
      <div>
        <h1 className="mb-2 font-headline text-headline-lg text-on-surface md:text-display-lg">
          Build Your Blueprint
        </h1>
        <p className="mb-8 text-body-lg text-on-surface-variant">
          Let&apos;s personalize your health journey with high-precision data.
        </p>

        {/* Stepper */}
        <ol className="mb-10 flex items-center gap-3">
          {STEPS.map((label, index) => (
            <li key={label} className="flex flex-1 items-center gap-3 last:flex-none">
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-body-md font-bold ${
                  index <= step
                    ? "bg-primary text-on-primary"
                    : "border border-outline-variant text-on-surface-variant"
                }`}
              >
                {index + 1}
              </span>
              <span
                className={`hidden text-body-md sm:block ${
                  index === step ? "font-bold text-primary" : "text-on-surface-variant"
                }`}
              >
                {label}
              </span>
              {index < STEPS.length - 1 && <span className="h-px flex-1 bg-outline-variant" />}
            </li>
          ))}
        </ol>

        {/* ---------------- Step 1: biometrics ---------------- */}
        {step === 0 && (
          <div className="animate-fade-up space-y-8">
            <div className="grid gap-6 sm:grid-cols-2">
              <UnitField
                label="Height"
                value={metricHeight ? heightCm : round1(Number(heightCm) / CM_PER_IN)}
                onChange={(v) => setHeightCm(v === "" ? "" : metricHeight ? v : round1(v * CM_PER_IN))}
                unit={metricHeight ? "CM" : "IN"}
                altUnit={metricHeight ? "FT/IN" : "CM"}
                onToggle={() => setMetricHeight((v) => !v)}
              />
              <UnitField
                label="Current Weight"
                value={metricWeight ? weightKg : round1(Number(weightKg) / KG_PER_LB)}
                onChange={(v) => setWeightKg(v === "" ? "" : metricWeight ? v : round1(v * KG_PER_LB))}
                unit={metricWeight ? "KG" : "LBS"}
                altUnit={metricWeight ? "LBS" : "KG"}
                onToggle={() => setMetricWeight((v) => !v)}
              />
            </div>

            <div className="grid gap-6 sm:grid-cols-2">
              <div>
                <label htmlFor="age" className="label-caps mb-2 block">
                  Age
                </label>
                <input
                  id="age"
                  type="number"
                  min={13}
                  max={120}
                  value={age}
                  onChange={(e) => setAge(e.target.value === "" ? "" : Number(e.target.value))}
                  className="field font-metric text-title-md"
                />
              </div>
              <div>
                <label htmlFor="sex" className="label-caps mb-2 block">
                  Sex (for BMR accuracy)
                </label>
                <select
                  id="sex"
                  value={sex}
                  onChange={(e) => setSex(e.target.value as Sex)}
                  className="field"
                >
                  <option value="unspecified">Prefer not to say</option>
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="activity" className="label-caps mb-2 block">
                Activity level
              </label>
              <select
                id="activity"
                value={activityLevel}
                onChange={(e) => setActivityLevel(e.target.value as ActivityLevel)}
                className="field"
              >
                {(Object.keys(ACTIVITY_LABELS) as ActivityLevel[]).map((level) => (
                  <option key={level} value={level}>
                    {ACTIVITY_LABELS[level]}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between pt-4">
              <button
                type="button"
                onClick={() => router.push("/dashboard")}
                className="font-semibold text-primary hover:underline"
              >
                Skip for now
              </button>
              <button
                type="button"
                disabled={!complete}
                onClick={() => setStep(1)}
                className="ai-button flex items-center gap-2 rounded-lg px-8 py-3.5 font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                Continue
                <span className="material-symbols-outlined text-[20px]">arrow_forward</span>
              </button>
            </div>
          </div>
        )}

        {/* ---------------- Step 2: goal ---------------- */}
        {step === 1 && (
          <div className="animate-fade-up space-y-8">
            <div>
              <h2 className="mb-1 font-headline text-headline-md text-on-surface">Primary Objective</h2>
              <p className="mb-6 text-body-md text-on-surface-variant">
                This sets your calorie target, step goal and how your daily score is weighted.
              </p>

              <div className="grid gap-4 md:grid-cols-3">
                {(Object.keys(GOAL_COPY) as Goal[]).map((key) => {
                  const copy = GOAL_COPY[key];
                  const selected = goal === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setGoal(key)}
                      aria-pressed={selected}
                      className={`rounded-xl border p-5 text-left transition-all ${
                        selected
                          ? "border-primary bg-primary/5 shadow-card ring-2 ring-primary/30"
                          : "border-outline-variant bg-surface-container-lowest hover:border-primary hover:shadow-card"
                      }`}
                    >
                      <span
                        className={`mb-4 flex h-11 w-11 items-center justify-center rounded-lg ${
                          key === "lose"
                            ? "bg-secondary/15 text-secondary"
                            : key === "gain"
                              ? "bg-primary/15 text-primary"
                              : "bg-tertiary/15 text-tertiary"
                        }`}
                      >
                        <span className="material-symbols-outlined">{copy.icon}</span>
                      </span>
                      <h3 className="mb-1 font-headline text-title-md text-on-surface">{copy.title}</h3>
                      <p className="text-body-md text-on-surface-variant">{copy.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {preview?.advisory && (
              <p className="rounded-lg border border-error/30 bg-error/10 px-4 py-3 text-body-md text-error">
                <span className="material-symbols-outlined mr-1 align-middle text-[18px]">warning</span>
                {preview.advisory}
              </p>
            )}

            {error && (
              <p role="alert" className="rounded-lg border border-error/30 bg-error/10 px-4 py-3 text-body-md text-error">
                {error}
              </p>
            )}

            <div className="flex items-center justify-between pt-4">
              <button
                type="button"
                onClick={() => setStep(0)}
                className="flex items-center gap-1 font-semibold text-on-surface-variant hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-[20px]">arrow_back</span>
                Back
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={handleSubmit}
                className="ai-button flex items-center gap-2 rounded-lg px-8 py-3.5 font-bold text-white disabled:opacity-60"
              >
                {pending ? "Generating plan…" : "Generate my plan"}
                {!pending && <span className="material-symbols-outlined text-[20px]">auto_awesome</span>}
              </button>
            </div>
          </div>
        )}

        {/* ---------------- Step 3: confirmation ---------------- */}
        {step === 2 && result && (
          <div className="animate-fade-up space-y-6">
            <div className="rounded-xl border-t-2 border-t-tertiary bg-surface-container-lowest p-6 shadow-card">
              <p className="label-caps mb-3 text-tertiary">Your AI strategy</p>
              <p className="mb-4 text-body-lg text-on-surface">{result.narrative.strategy}</p>
              <p className="text-body-md text-on-surface-variant">{result.narrative.reasoning}</p>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <Stat label="Target weight" value={`${result.plan.targetWeightKg} kg`} />
              <Stat
                label="Timeline"
                value={result.plan.weeksToTarget > 0 ? `${result.plan.weeksToTarget} weeks` : "Maintain"}
              />
              <Stat label="Daily calories" value={`${result.plan.dailyCalorieTarget} kcal`} />
            </div>

            <div className="rounded-xl border border-outline-variant/30 bg-surface-container p-6">
              <p className="label-caps mb-4">Milestones</p>
              <ul className="space-y-3">
                {result.narrative.milestones.map((m, i) => (
                  <li key={i} className="flex items-start gap-3 text-body-md text-on-surface">
                    <span className="material-symbols-outlined text-[20px] text-secondary">check_circle</span>
                    {m}
                  </li>
                ))}
              </ul>
            </div>

            {result.plan.calorieFloorApplied && (
              <p className="rounded-lg border border-secondary/30 bg-secondary/10 px-4 py-3 text-body-md text-secondary">
                Your calorie target was raised to the minimum safe intake for your profile.
              </p>
            )}

            {result.degraded && (
              <p className="rounded-lg border border-outline-variant bg-surface-container px-4 py-3 text-body-md text-on-surface-variant">
                Generated with the built-in rule engine — set <code className="font-metric">OPENROUTER_API_KEY</code> for
                AI-written coaching.
              </p>
            )}

            <button
              type="button"
              onClick={() => {
                router.push("/dashboard");
                router.refresh();
              }}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-3.5 font-bold text-on-primary transition-all hover:brightness-110"
            >
              Go to dashboard
              <span className="material-symbols-outlined text-[20px]">arrow_forward</span>
            </button>
          </div>
        )}
      </div>

      {/* ---------------------------------------------------------------- */}
      {/* Live AI insight panel                                             */}
      {/* ---------------------------------------------------------------- */}
      <aside className="space-y-gutter lg:sticky lg:top-6 lg:self-start">
        <div className="rounded-xl border-2 border-tertiary bg-surface-container-lowest p-6 shadow-card">
          <p className="label-caps mb-5 text-tertiary">AI Insight Prediction</p>

          <p className="mb-1 text-body-md text-on-surface-variant">Target Weight</p>
          <p className="mb-5 border-b border-outline-variant pb-4 font-metric text-metric-xl text-on-surface">
            {preview ? preview.targetWeightKg : "--.-"}{" "}
            <span className="text-title-md text-on-surface-variant">KG</span>
          </p>

          <div className="mb-5 grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-surface-container p-4">
              <p className="label-caps mb-1">Timeline</p>
              <p className="font-metric text-title-md text-on-surface">
                {preview && preview.weeksToTarget > 0 ? `${preview.weeksToTarget} Weeks` : "-- Weeks"}
              </p>
            </div>
            <div className="rounded-lg bg-surface-container p-4">
              <p className="label-caps mb-1">Weekly Delta</p>
              <p
                className={`font-metric text-title-md ${
                  preview && preview.weeklyDeltaKg !== 0 ? "text-secondary" : "text-on-surface-variant"
                }`}
              >
                {preview && preview.weeklyDeltaKg !== 0
                  ? `${preview.weeklyDeltaKg > 0 ? "+" : ""}${preview.weeklyDeltaKg} kg`
                  : "0.0 kg"}
              </p>
            </div>
          </div>

          <div className="glass-insight rounded-lg p-4">
            <p className="mb-1 flex items-center gap-2 text-body-md font-semibold text-on-surface">
              <span className="material-symbols-outlined text-[18px] text-tertiary">target</span>
              Strategy
            </p>
            <p className="text-body-md text-on-surface-variant">
              {preview
                ? `${goalVerb(goal)} at ${Math.abs(preview.weeklyDeltaKg)} kg/week on about ${preview.dailyCalorieTarget} kcal a day. Maintenance is ${preview.tdee} kcal.`
                : "Enter your metrics to generate a personalized AI biological trajectory."}
            </p>
          </div>

          {preview && (
            <div className="mt-5 grid grid-cols-3 gap-3 border-t border-outline-variant pt-5">
              <MiniStat label="BMI" value={String(preview.bmi)} note={preview.bmiCategory} />
              <MiniStat label="BMR" value={String(preview.bmr)} note="kcal" />
              <MiniStat label="TDEE" value={String(preview.tdee)} note="kcal" />
            </div>
          )}
        </div>

        <div className="rounded-xl bg-surface-container p-6">
          <p className="mb-2 font-semibold text-on-surface">Why do we need this?</p>
          <p className="text-body-md italic text-on-surface-variant">
            Height, weight, age and activity feed the Mifflin-St Jeor equation, which sets your BMR and
            maintenance calories. Those numbers become your daily calorie target — and that target is what your
            score is measured against.
          </p>
        </div>

        <div className="rounded-xl border border-outline-variant/40 p-6">
          <p className="text-body-md text-on-surface-variant">
            Vitalis AI provides general wellness guidance, not medical advice. Talk to a healthcare professional
            before starting a new diet or exercise programme.
          </p>
        </div>
      </aside>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Small presentational helpers
// ---------------------------------------------------------------------------

function goalVerb(goal: Goal): string {
  if (goal === "lose") return "Lose weight";
  if (goal === "gain") return "Build mass";
  return "Hold steady";
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function UnitField({
  label,
  value,
  onChange,
  unit,
  altUnit,
  onToggle,
}: {
  label: string;
  value: number | "";
  onChange: (value: number | "") => void;
  unit: string;
  altUnit: string;
  onToggle: () => void;
}) {
  const id = label.toLowerCase().replace(/\s+/g, "-");
  return (
    <div>
      <label htmlFor={id} className="label-caps mb-2 block">
        {label}
      </label>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <input
            id={id}
            type="number"
            step="0.1"
            value={value}
            onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))}
            className="field pr-14 font-metric text-title-md"
          />
          <span className="label-caps absolute right-4 top-1/2 -translate-y-1/2">{unit}</span>
        </div>
        <button
          type="button"
          onClick={onToggle}
          className="label-caps rounded-lg border border-outline-variant bg-surface-container px-4 text-on-surface transition-colors hover:border-primary hover:text-primary"
        >
          {altUnit}
        </button>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-outline-variant/30 bg-surface-container p-5">
      <p className="label-caps mb-2">{label}</p>
      <p className="font-metric text-title-md text-on-surface">{value}</p>
    </div>
  );
}

function MiniStat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div>
      <p className="label-caps mb-1">{label}</p>
      <p className="font-metric text-body-lg font-bold text-on-surface">{value}</p>
      <p className="text-[11px] capitalize text-on-surface-variant">{note}</p>
    </div>
  );
}
