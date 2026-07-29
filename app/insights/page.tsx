import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { getOrCreateProfile } from "@/lib/supabase/profile";
import { AppShell } from "@/components/app-shell";
import { METRIC_WEIGHTS, calculateScore, type MetricKey } from "@/lib/scoring";
import { targetsForProfile } from "@/lib/targets";
import type { DailyAnalysis, DailyLog } from "@/lib/supabase/types";

export const metadata = { title: "Insights — Vitalis AI" };
export const dynamic = "force-dynamic";

const METRIC_LABELS: Record<MetricKey, string> = {
  steps: "Steps",
  sleep: "Sleep",
  phone: "Screen time",
  intake: "Calorie intake",
  burn: "Calories burned",
};

export default async function InsightsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const profile = await getOrCreateProfile(supabase, user);
  if (!profile.onboarded) redirect("/onboarding");

  const [{ data: logs }, { data: analyses }] = await Promise.all([
    supabase
      .from("daily_logs")
      .select("*")
      .eq("user_id", user.id)
      .order("log_date", { ascending: false })
      .limit(30)
      .returns<DailyLog[]>(),
    supabase
      .from("ai_analyses")
      .select("content, created_at, log_date")
      .eq("user_id", user.id)
      .eq("kind", "daily_analysis")
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  const targets = targetsForProfile(profile);
  const rows = (logs ?? []).map((log) => ({
    log,
    score: calculateScore(
      {
        steps: log.steps,
        phoneMinutes: log.phone_minutes,
        sleepMinutes: log.sleep_minutes,
        caloriesIn: log.calories_in,
        caloriesOut: log.calories_out,
      },
      targets,
    ),
  }));

  // Average achievement per metric across the window — shows what consistently drags.
  const averages = (Object.keys(METRIC_WEIGHTS) as MetricKey[]).map((key) => {
    const values = rows.map((r) => r.score.breakdown.find((m) => m.key === key)?.ratio ?? 0);
    const mean = values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
    return { key, mean };
  });

  const avgScore = rows.length ? Math.round(rows.reduce((a, r) => a + r.score.total, 0) / rows.length) : 0;
  const bestDay = rows.reduce<(typeof rows)[number] | null>(
    (best, r) => (!best || r.score.total > best.score.total ? r : best),
    null,
  );

  return (
    <AppShell profile={profile} active="/insights">
      <div className="mx-auto max-w-container space-y-gutter">
        <header>
          <h1 className="mb-1 font-headline text-headline-lg text-on-surface">Insights</h1>
          <p className="text-body-lg text-on-surface-variant">
            Your last {rows.length} logged {rows.length === 1 ? "day" : "days"}.
          </p>
        </header>

        {rows.length === 0 ? (
          <div className="rounded-xl border border-outline-variant/30 bg-surface-container p-10 text-center">
            <span className="material-symbols-outlined mb-3 text-[40px] text-outline">query_stats</span>
            <p className="font-headline text-title-md text-on-surface">Nothing logged yet</p>
            <p className="mt-1 text-body-md text-on-surface-variant">
              Log a day on the dashboard and your trends will show up here.
            </p>
          </div>
        ) : (
          <>
            <section className="grid gap-4 sm:grid-cols-3">
              <SummaryCard label="Average score" value={String(avgScore)} suffix="/ 100" />
              <SummaryCard
                label="Best day"
                value={bestDay ? String(bestDay.score.total) : "--"}
                suffix={bestDay ? bestDay.log.log_date.slice(5) : ""}
              />
              <SummaryCard label="Current streak" value={String(profile.current_streak)} suffix="days" />
            </section>

            {/* Consistency by metric */}
            <section className="rounded-xl border border-outline-variant/30 bg-surface-container p-6 shadow-card">
              <h2 className="mb-1 font-headline text-title-md text-on-surface">Consistency by metric</h2>
              <p className="mb-6 text-body-md text-on-surface-variant">
                Average achievement across the window. The shortest bar is your best lever.
              </p>

              <div className="space-y-4">
                {averages
                  .slice()
                  .sort((a, b) => a.mean - b.mean)
                  .map(({ key, mean }) => (
                    <div key={key}>
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="text-body-md font-medium text-on-surface">{METRIC_LABELS[key]}</span>
                        <span className="font-metric text-body-md text-on-surface-variant">
                          {Math.round(mean * 100)}%
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-on-surface/10">
                        <div
                          className={`h-full rounded-full ${
                            mean >= 0.8 ? "bg-secondary" : mean >= 0.5 ? "bg-primary" : "bg-error"
                          }`}
                          style={{ width: `${Math.max(2, mean * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
              </div>
            </section>

            {/* History table */}
            <section className="overflow-hidden rounded-xl border border-outline-variant/30 bg-surface-container-lowest shadow-card">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px]">
                  <thead className="bg-surface-container">
                    <tr className="text-left">
                      {["Date", "Score", "Steps", "Sleep", "Screen", "In", "Burned"].map((h) => (
                        <th key={h} scope="col" className="label-caps px-5 py-4">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(({ log, score }) => (
                      <tr key={log.id} className="border-t border-outline-variant/30 hover:bg-surface-container/60">
                        <td className="px-5 py-3.5 font-metric text-on-surface-variant">{log.log_date}</td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-block rounded-full px-2.5 py-0.5 font-metric font-bold ${
                              score.total >= 75
                                ? "bg-secondary/15 text-secondary"
                                : score.total >= 50
                                  ? "bg-primary/15 text-primary"
                                  : "bg-error/15 text-error"
                            }`}
                          >
                            {score.total}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 font-metric text-on-surface">
                          {log.steps.toLocaleString("en-US")}
                        </td>
                        <td className="px-5 py-3.5 font-metric text-on-surface">
                          {(log.sleep_minutes / 60).toFixed(1)}h
                        </td>
                        <td className="px-5 py-3.5 font-metric text-on-surface">
                          {(log.phone_minutes / 60).toFixed(1)}h
                        </td>
                        <td className="px-5 py-3.5 font-metric text-on-surface">
                          {log.calories_in.toLocaleString("en-US")}
                        </td>
                        <td className="px-5 py-3.5 font-metric text-on-surface">
                          {log.calories_out.toLocaleString("en-US")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Past AI analyses */}
            {analyses && analyses.length > 0 && (
              <section className="rounded-xl border border-outline-variant/30 bg-surface-container p-6 shadow-card">
                <h2 className="mb-5 flex items-center gap-2 font-headline text-title-md text-on-surface">
                  <span className="material-symbols-outlined text-tertiary">history</span>
                  Recent AI analyses
                </h2>
                <ul className="space-y-4">
                  {analyses.map((row, i) => {
                    const content = row.content as DailyAnalysis;
                    return (
                      <li key={i} className="rounded-lg border-l-2 border-l-tertiary bg-surface-container-high p-4">
                        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                          <p className="font-bold text-on-surface">{content.headline}</p>
                          <span className="label-caps">{row.log_date}</span>
                        </div>
                        <p className="text-body-md text-on-surface-variant">{content.summary}</p>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}

function SummaryCard({ label, value, suffix }: { label: string; value: string; suffix?: string }) {
  return (
    <div className="rounded-xl border border-outline-variant/30 bg-surface-container p-6">
      <p className="label-caps mb-2">{label}</p>
      <p className="font-metric text-metric-xl leading-none text-on-surface">
        {value}
        {suffix && <span className="ml-2 text-title-md text-on-surface-variant">{suffix}</span>}
      </p>
    </div>
  );
}
