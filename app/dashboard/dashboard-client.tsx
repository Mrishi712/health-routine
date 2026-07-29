"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { ScoreRing } from "@/components/score-ring";
import { MetricCard } from "@/components/metric-card";
import { LogMetricsForm } from "./log-form";
import { BAND_COPY, type ScoreResult, type ScoringTargets } from "@/lib/scoring";
import type { QuotaState } from "@/lib/ai/quota";
import type { DailyAnalysis, DailyLog, Profile } from "@/lib/supabase/types";

interface Props {
  profile: Profile;
  targets: ScoringTargets;
  todayLog: DailyLog | null;
  initialScore: ScoreResult | null;
  initialQuota: QuotaState;
  initialAnalysis: DailyAnalysis | null;
  history: { log_date: string; score: number }[];
  weekDelta: number | null;
}

export function DashboardClient({
  profile,
  targets,
  todayLog,
  initialScore,
  initialQuota,
  initialAnalysis,
  history,
  weekDelta,
}: Props) {
  const router = useRouter();

  const [score, setScore] = useState<ScoreResult | null>(initialScore);
  const [quota, setQuota] = useState<QuotaState>(initialQuota);
  const [analysis, setAnalysis] = useState<DailyAnalysis | null>(initialAnalysis);
  const [streak, setStreak] = useState(profile.current_streak);
  const [logOpen, setLogOpen] = useState(!todayLog);

  const [analysing, setAnalysing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [degradedNote, setDegradedNote] = useState<string | null>(null);

  const band = score ? BAND_COPY[score.band] : null;

  async function runAnalysis() {
    setAnalysing(true);
    setAnalysisError(null);
    setDegradedNote(null);

    try {
      const res = await fetch("/api/analyze", { method: "POST" });
      const data = await res.json();

      if (!res.ok) {
        setAnalysisError(data.message ?? data.error ?? "Analysis failed.");
        if (data.quota) setQuota(data.quota);
        return;
      }

      setAnalysis(data.analysis);
      setQuota(data.quota);
      if (data.degraded) setDegradedNote(data.degradedReason ?? "Showing rule-based analysis.");
    } catch {
      setAnalysisError("Network error — please try again.");
    } finally {
      setAnalysing(false);
    }
  }

  function handleLogged(payload: { score: ScoreResult; streak: number }) {
    setScore(payload.score);
    setStreak(payload.streak);
    setLogOpen(false);
    router.refresh();
  }

  return (
    <div className="grid grid-cols-1 gap-gutter xl:grid-cols-12">
      {/* ------------------------------------------------------------- */}
      {/* Left column                                                    */}
      {/* ------------------------------------------------------------- */}
      <div className="space-y-gutter xl:col-span-8">
        {/* Hero */}
        <section className="relative flex flex-col items-center gap-8 overflow-hidden rounded-xl border border-outline-variant/30 bg-surface-container p-8 shadow-card md:flex-row">
          <ScoreRing score={score?.total ?? null} />

          <div className="z-10 flex-grow text-center md:text-left">
            {band && (
              <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-secondary/15 px-3 py-1 text-secondary">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-secondary opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-secondary" />
                </span>
                <span className="label-caps text-secondary">{band.chip}</span>
              </div>
            )}

            <h1 className="mb-2 font-headline text-headline-md text-on-surface md:text-headline-lg">
              {band ? band.title : "No data logged today"}
            </h1>

            <p className="max-w-md text-body-lg text-on-surface-variant">
              {analysis
                ? analysis.summary
                : score
                  ? `You're at ${score.total} out of 100. Run an AI analysis for a breakdown and tomorrow's plan.`
                  : "Log today's steps, sleep, screen time and calories to generate your health score."}
            </p>

            <div className="mt-6 flex flex-wrap justify-center gap-3 md:justify-start">
              <div className="flex items-center gap-2 rounded-lg bg-surface-container-high px-4 py-2">
                <span className="material-symbols-outlined filled text-orange-400">local_fire_department</span>
                <span className="font-bold text-on-surface">
                  {streak} Day{streak === 1 ? "" : "s"} Streak
                </span>
              </div>

              {weekDelta !== null && (
                <div className="flex items-center gap-2 rounded-lg bg-surface-container-high px-4 py-2">
                  <span className="material-symbols-outlined text-primary">
                    {weekDelta >= 0 ? "trending_up" : "trending_down"}
                  </span>
                  <span className="font-bold text-on-surface">
                    {weekDelta >= 0 ? "+" : ""}
                    {weekDelta} vs LW
                  </span>
                </div>
              )}

              <button
                type="button"
                onClick={() => setLogOpen((v) => !v)}
                className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 font-bold text-on-primary transition-all hover:brightness-110 active:scale-95"
              >
                <span className="material-symbols-outlined text-[20px]">
                  {todayLog ? "edit" : "add_circle"}
                </span>
                {todayLog ? "Edit today" : "Log today"}
              </button>
            </div>
          </div>
        </section>

        {/* Log form */}
        {logOpen && (
          <LogMetricsForm
            targets={targets}
            existing={todayLog}
            onLogged={handleLogged}
            onCancel={todayLog ? () => setLogOpen(false) : undefined}
          />
        )}

        {/* Metric breakdown */}
        {score && (
          <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {score.breakdown.map((metric) => (
              <MetricCard key={metric.key} metric={metric} note={metricNote(metric.key, targets)} />
            ))}
          </section>
        )}

        {/* 14-day trend */}
        {history.length > 1 && <TrendChart history={history} />}
      </div>

      {/* ------------------------------------------------------------- */}
      {/* Right rail                                                     */}
      {/* ------------------------------------------------------------- */}
      <div className="space-y-gutter xl:col-span-4">
        {/* Daily recommendations */}
        <section className="rounded-xl border border-outline-variant/30 bg-surface-container p-6 shadow-card">
          <h2 className="mb-5 flex items-center gap-2 font-headline text-title-md text-on-surface">
            <span className="material-symbols-outlined text-tertiary">auto_awesome</span>
            Daily Recommendations
          </h2>

          {analysis ? (
            <ul className="space-y-3">
              {analysis.recommendations.map((rec, i) => (
                <li key={i} className="flex gap-3 rounded-lg bg-surface-container-high p-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-tertiary/15 text-tertiary">
                    <span className="material-symbols-outlined text-[20px]">{rec.icon}</span>
                  </span>
                  <div>
                    <p className="mb-1 font-bold text-on-surface">{rec.title}</p>
                    <p className="text-body-md text-on-surface-variant">{rec.body}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-lg bg-surface-container-high p-4 text-body-md text-on-surface-variant">
              {score
                ? "Run today's analysis to get personalised recommendations."
                : "Log today's metrics first — recommendations are based on your actual numbers."}
            </p>
          )}

          {analysis && (
            <div className="mt-5 space-y-3 border-t border-outline-variant/40 pt-5">
              <Insight icon="trophy" tone="text-secondary" label="Biggest win" body={analysis.biggestWin} />
              <Insight icon="target" tone="text-error" label="Weakest link" body={analysis.weakestLink} />
              <Insight icon="wb_sunny" tone="text-primary" label="Tomorrow" body={analysis.tomorrowFocus} />
            </div>
          )}
        </section>

        {/* Deep analysis + quota */}
        <section className="glass-insight rounded-xl p-6">
          <div className="mb-4 flex items-start justify-between gap-3">
            <h2 className="flex items-center gap-2 font-headline text-title-md text-on-surface">
              <span className="material-symbols-outlined text-tertiary">analytics</span>
              Deep Analysis
            </h2>
            <span className="label-caps shrink-0 rounded-lg bg-tertiary/20 px-2 py-1 text-center leading-tight text-tertiary">
              {quota.remaining}/{quota.limit}
              <br />
              remaining
            </span>
          </div>

          <p className="mb-5 text-body-md text-on-surface-variant">
            {analysis
              ? analysis.headline
              : "Run the analytics engine over today's metrics for a full breakdown, a win, a weak spot and three concrete actions."}
          </p>

          <button
            type="button"
            onClick={runAnalysis}
            disabled={analysing || quota.remaining <= 0 || !score}
            className="ai-button flex w-full items-center justify-center gap-2 rounded-lg py-3.5 font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {analysing ? (
              "Analysing…"
            ) : (
              <>
                <span className="material-symbols-outlined text-[20px]">bolt</span>
                {analysis ? "Re-run analysis" : "Run deep scan"}
              </>
            )}
          </button>

          {!score && (
            <p className="mt-3 text-center text-body-md text-on-surface-variant">Log today&apos;s metrics first.</p>
          )}

          {quota.remaining <= 0 && (
            <p className="mt-3 text-center text-body-md text-on-surface-variant">
              Limit reached — resets at midnight UTC.
            </p>
          )}

          {analysisError && (
            <p role="alert" className="mt-3 rounded-lg bg-error/10 px-3 py-2 text-body-md text-error">
              {analysisError}
            </p>
          )}

          {degradedNote && (
            <p className="mt-3 rounded-lg bg-surface-container-high px-3 py-2 text-body-md text-on-surface-variant">
              {degradedNote}
            </p>
          )}
        </section>

        {/* Plan summary */}
        <section className="rounded-xl border border-outline-variant/30 bg-surface-container p-6">
          <h2 className="mb-4 font-headline text-title-md text-on-surface">Your plan</h2>
          <dl className="space-y-3">
            <PlanRow label="Goal" value={goalLabel(profile.goal)} />
            {profile.weight_kg && <PlanRow label="Current weight" value={`${profile.weight_kg} kg`} />}
            {profile.target_weight_kg && <PlanRow label="Target weight" value={`${profile.target_weight_kg} kg`} />}
            <PlanRow label="Calorie target" value={`${targets.calorieTarget} kcal`} />
            <PlanRow label="Step goal" value={targets.stepGoal.toLocaleString("en-US")} />
            <PlanRow label="Longest streak" value={`${profile.longest_streak} days`} />
          </dl>
        </section>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function metricNote(key: string, t: ScoringTargets): string {
  switch (key) {
    case "steps":
      return `Daily goal: ${t.stepGoal.toLocaleString("en-US")}`;
    case "sleep":
      return "Target 7h–9h";
    case "phone":
      return `Budget: ${Math.round(t.phoneBudgetMinutes / 60)}h`;
    case "intake":
      return `Target: ${t.calorieTarget.toLocaleString("en-US")} kcal`;
    case "burn":
      return `Target: ${t.burnTarget} kcal active`;
    default:
      return "";
  }
}

function goalLabel(goal: Profile["goal"]): string {
  return goal === "lose" ? "Weight loss" : goal === "gain" ? "Muscle gain" : "Stay healthy";
}

function PlanRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-body-md text-on-surface-variant">{label}</dt>
      <dd className="font-metric font-semibold text-on-surface">{value}</dd>
    </div>
  );
}

function Insight({ icon, tone, label, body }: { icon: string; tone: string; label: string; body: string }) {
  return (
    <div className="flex gap-3">
      <span className={`material-symbols-outlined shrink-0 text-[20px] ${tone}`}>{icon}</span>
      <p className="text-body-md text-on-surface-variant">
        <span className="font-semibold text-on-surface">{label}: </span>
        {body}
      </p>
    </div>
  );
}

/** Inline 14-day score sparkline — no chart library needed. */
function TrendChart({ history }: { history: { log_date: string; score: number }[] }) {
  const max = 100;
  return (
    <section className="rounded-xl border border-outline-variant/30 bg-surface-container p-6 shadow-card">
      <h2 className="mb-1 font-headline text-title-md text-on-surface">Score trend</h2>
      <p className="mb-6 text-body-md text-on-surface-variant">Last {history.length} logged days</p>

      <div className="flex h-40 items-end gap-1.5">
        {history.map((day) => (
          <div key={day.log_date} className="group relative flex flex-1 flex-col items-center justify-end">
            <div
              className="w-full rounded-t bg-primary/70 transition-all group-hover:bg-primary"
              style={{ height: `${Math.max(3, (day.score / max) * 100)}%` }}
            />
            <span className="pointer-events-none absolute -top-7 z-10 hidden rounded bg-inverse-surface px-2 py-1 font-metric text-[11px] text-inverse-on-surface group-hover:block">
              {day.score}
            </span>
          </div>
        ))}
      </div>

      <div className="mt-2 flex justify-between text-[11px] text-on-surface-variant">
        <span>{history[0]?.log_date.slice(5)}</span>
        <span>{history[history.length - 1]?.log_date.slice(5)}</span>
      </div>
    </section>
  );
}
