import { Suspense } from "react";
import { LoginForm } from "./login-form";
import { ThemeToggle } from "@/components/theme-toggle";

export const metadata = { title: "Sign in — Vitalis AI" };

export default function LoginPage() {
  return (
    <main className="grid min-h-screen bg-gradient-to-br from-surface via-surface-container-low to-surface-container lg:grid-cols-2">
      <div className="absolute right-4 top-4 z-10">
        <ThemeToggle />
      </div>

      {/* Brand panel */}
      <section className="relative hidden flex-col justify-center overflow-hidden p-margin-desktop lg:flex">
        <div
          aria-hidden
          className="absolute -left-24 top-1/4 h-96 w-96 rounded-full bg-primary/20 blur-3xl"
        />
        <div
          aria-hidden
          className="absolute bottom-1/4 right-0 h-80 w-80 rounded-full bg-tertiary/20 blur-3xl"
        />

        <div className="relative z-10 max-w-lg">
          <div className="mb-10 inline-flex items-center gap-3 rounded-full border border-outline-variant/40 bg-surface-container-lowest/60 px-4 py-2 backdrop-blur">
            <span className="material-symbols-outlined text-primary">monitor_heart</span>
            <span className="font-metric text-label-caps uppercase tracking-widest text-on-surface-variant">
              Integrated Health Analytics
            </span>
          </div>

          <h1 className="mb-6 font-headline text-display-lg ai-gradient-text">Precision Wellness</h1>

          <p className="mb-10 text-body-lg text-on-surface-variant">
            Vitalis AI synthesises your steps, sleep, screen time and calories into a single daily
            score — then tells you exactly what to change tomorrow.
          </p>

          <ul className="space-y-4">
            {[
              { icon: "insights", text: "A deterministic 0–100 score you can actually audit" },
              { icon: "auto_awesome", text: "AI analysis and daily recommendations, twice a day" },
              { icon: "local_fire_department", text: "Streaks and a global leaderboard to keep you honest" },
            ].map((item) => (
              <li key={item.icon} className="flex items-center gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <span className="material-symbols-outlined">{item.icon}</span>
                </span>
                <span className="text-body-md text-on-surface-variant">{item.text}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Auth card */}
      <section className="flex items-center justify-center p-margin-mobile lg:p-margin-desktop">
        <Suspense fallback={null}>
          <LoginForm />
        </Suspense>
      </section>
    </main>
  );
}
