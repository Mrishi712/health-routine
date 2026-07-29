/** Progress ring for the daily health score. 10% track, rounded cap. */
export function ScoreRing({
  score,
  size = 192,
  label = "Score",
}: {
  score: number | null;
  size?: number;
  label?: string;
}) {
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const pct = Math.max(0, Math.min(100, score ?? 0)) / 100;
  const offset = circumference * (1 - pct);

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg className="h-full w-full -rotate-90" viewBox="0 0 100 100" aria-hidden>
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="transparent"
          stroke="currentColor"
          strokeWidth="8"
          className="text-on-surface/10"
        />
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="transparent"
          stroke="currentColor"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="text-primary"
          style={{ transition: "stroke-dashoffset 1s ease-in-out" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-metric text-metric-xl leading-none text-primary">
          {score === null ? "--" : score}
        </span>
        <span className="label-caps mt-1 tracking-widest text-outline">{label}</span>
      </div>
      <span className="sr-only">
        {score === null ? "No score logged today" : `Health score ${score} out of 100`}
      </span>
    </div>
  );
}
