"use client";

import { useState } from "react";
import { calculateScore, type ScoreResult, type ScoringTargets } from "@/lib/scoring";
import type { DailyLog } from "@/lib/supabase/types";

interface Props {
  targets: ScoringTargets;
  existing: DailyLog | null;
  onLogged: (payload: { score: ScoreResult; streak: number }) => void;
  onCancel?: () => void;
}

/**
 * Today's five metrics. The preview score is computed locally with the same
 * engine the server uses, so the number never jumps on save.
 */
export function LogMetricsForm({ targets, existing, onLogged, onCancel }: Props) {
  const [steps, setSteps] = useState(existing?.steps ?? 0);
  const [sleepHours, setSleepHours] = useState((existing?.sleep_minutes ?? 0) / 60);
  const [phoneHours, setPhoneHours] = useState((existing?.phone_minutes ?? 0) / 60);
  const [caloriesIn, setCaloriesIn] = useState(existing?.calories_in ?? 0);
  const [caloriesOut, setCaloriesOut] = useState(existing?.calories_out ?? 0);

  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const preview = calculateScore(
    {
      steps,
      sleepMinutes: Math.round(sleepHours * 60),
      phoneMinutes: Math.round(phoneHours * 60),
      caloriesIn,
      caloriesOut,
    },
    targets,
  );

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);

    try {
      const res = await fetch("/api/log", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          steps,
          sleepMinutes: Math.round(sleepHours * 60),
          phoneMinutes: Math.round(phoneHours * 60),
          caloriesIn,
          caloriesOut,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not save your log.");
        return;
      }

      onLogged({ score: data.score, streak: data.streak });
    } catch {
      setError("Network error — please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="animate-fade-up rounded-xl border border-outline-variant/30 bg-surface-container-lowest p-6 shadow-card"
    >
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-title-md text-on-surface">
            {existing ? "Edit today's metrics" : "Log today's metrics"}
          </h2>
          <p className="text-body-md text-on-surface-variant">All five feed your score.</p>
        </div>
        <div className="text-right">
          <p className="label-caps">Live score</p>
          <p className="font-metric text-[32px] font-bold leading-none text-primary">{preview.total}</p>
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <NumberField
          label="Steps walked"
          icon="directions_walk"
          value={steps}
          onChange={setSteps}
          min={0}
          max={200000}
          step={100}
          hint={`Goal ${targets.stepGoal.toLocaleString("en-US")}`}
        />
        <NumberField
          label="Sleep"
          icon="bedtime"
          value={sleepHours}
          onChange={setSleepHours}
          min={0}
          max={24}
          step={0.25}
          suffix="hours"
          hint="Target 7–9h"
        />
        <NumberField
          label="Phone / screen time"
          icon="phone_iphone"
          value={phoneHours}
          onChange={setPhoneHours}
          min={0}
          max={24}
          step={0.25}
          suffix="hours"
          hint={`Budget ${Math.round(targets.phoneBudgetMinutes / 60)}h`}
        />
        <NumberField
          label="Calories eaten"
          icon="restaurant"
          value={caloriesIn}
          onChange={setCaloriesIn}
          min={0}
          max={20000}
          step={10}
          suffix="kcal"
          hint={`Target ${targets.calorieTarget.toLocaleString("en-US")}`}
        />
        <NumberField
          label="Calories burned"
          icon="local_fire_department"
          value={caloriesOut}
          onChange={setCaloriesOut}
          min={0}
          max={20000}
          step={10}
          suffix="kcal"
          hint={`Target ${targets.burnTarget} active`}
        />

        <div className="flex flex-col justify-end rounded-lg bg-surface-container p-4">
          <p className="label-caps mb-2">Net balance</p>
          <p className="font-metric text-title-md text-on-surface">
            {caloriesIn - caloriesOut >= 0 ? "+" : ""}
            {(caloriesIn - caloriesOut).toLocaleString("en-US")} kcal
          </p>
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-5 rounded-lg border border-error/30 bg-error/10 px-4 py-3 text-body-md text-error">
          {error}
        </p>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg px-6 py-3 font-semibold text-on-surface-variant hover:bg-surface-container"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={pending}
          className="flex items-center gap-2 rounded-lg bg-primary px-8 py-3 font-bold text-on-primary transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
        >
          {pending ? "Saving…" : existing ? "Update log" : "Save log"}
          {!pending && <span className="material-symbols-outlined text-[20px]">check</span>}
        </button>
      </div>
    </form>
  );
}

function NumberField({
  label,
  icon,
  value,
  onChange,
  min,
  max,
  step,
  suffix,
  hint,
}: {
  label: string;
  icon: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step: number;
  suffix?: string;
  hint?: string;
}) {
  const id = label.toLowerCase().replace(/[^a-z]+/g, "-");
  return (
    <div>
      <label htmlFor={id} className="label-caps mb-2 flex items-center gap-1.5">
        <span className="material-symbols-outlined text-[16px]">{icon}</span>
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => {
            const next = Number(e.target.value);
            onChange(Number.isFinite(next) ? Math.min(max, Math.max(min, next)) : min);
          }}
          className={`field font-metric text-title-md ${suffix ? "pr-16" : ""}`}
        />
        {suffix && <span className="label-caps absolute right-4 top-1/2 -translate-y-1/2">{suffix}</span>}
      </div>
      {hint && <p className="mt-1.5 text-[11px] text-on-surface-variant">{hint}</p>}
    </div>
  );
}
