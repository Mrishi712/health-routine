import type { MetricScore, MetricStatus } from "@/lib/scoring";

const TONE: Record<MetricStatus, { bar: string; chip: string; icon: string }> = {
  excellent: { bar: "bg-secondary", chip: "text-secondary", icon: "bg-secondary/15 text-secondary" },
  good: { bar: "bg-primary", chip: "text-primary", icon: "bg-primary/15 text-primary" },
  fair: { bar: "bg-tertiary", chip: "text-tertiary", icon: "bg-tertiary/15 text-tertiary" },
  poor: { bar: "bg-error", chip: "text-error", icon: "bg-error/15 text-error" },
};

const ICONS: Record<string, string> = {
  steps: "directions_walk",
  sleep: "bedtime",
  phone: "phone_iphone",
  intake: "restaurant",
  burn: "local_fire_department",
};

export function MetricCard({ metric, note }: { metric: MetricScore; note?: string }) {
  const tone = TONE[metric.status];

  return (
    <div className="rounded-xl border border-outline-variant/20 bg-surface-container p-6 shadow-sm transition-all hover:shadow-card">
      <div className="mb-6 flex items-start justify-between">
        <span className={`flex h-11 w-11 items-center justify-center rounded-lg ${tone.icon}`}>
          <span className="material-symbols-outlined">{ICONS[metric.key] ?? "monitor_heart"}</span>
        </span>
        <span className={`label-caps ${tone.chip}`}>
          {metric.score}/{metric.maxScore} pts
        </span>
      </div>

      <h3 className="mb-1 font-metric text-[26px] font-bold leading-tight text-on-surface">{metric.detail.split(" (")[0]}</h3>
      <p className="mb-4 text-body-md text-on-surface-variant">{note ?? metric.label}</p>

      <div
        className="h-2 w-full overflow-hidden rounded-full bg-on-surface/10"
        role="progressbar"
        aria-valuenow={Math.round(metric.ratio * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${metric.label} progress`}
      >
        <div
          className={`h-full rounded-full transition-all duration-1000 ${tone.bar}`}
          style={{ width: `${Math.max(2, metric.ratio * 100)}%` }}
        />
      </div>
    </div>
  );
}
