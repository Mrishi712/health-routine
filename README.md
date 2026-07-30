# Vitalis AI

A health tracker that turns five daily inputs — **steps, sleep, phone/screen time, calories eaten and calories burned** — into a single auditable 0–100 score, then layers AI coaching, streaks and a global leaderboard on top.

Built with **Next.js 15** (App Router) · **Supabase** (auth, Postgres, RLS) · **OpenRouter** · **Tailwind CSS** · **TypeScript**.

> **Running it locally:** see **[SETUP.md](SETUP.md)** · **Deploying:** see **[DEPLOY.md](DEPLOY.md)**

---

## What it does

- **Daily health score (0–100)** — five metrics, deterministic and reproducible, computed server-side
- **AI analysis** — a summary, your biggest win, your weakest link, three concrete actions and a focus for tomorrow, **capped at 2 runs per day**
- **Personal weight plan** — height/weight/age/activity plus a goal of *lose / gain / stay healthy* produces a target weight, safe weekly rate, timeline and calorie target
- **Streaks** — consecutive logged days, maintained by a database trigger
- **Global leaderboard** — weekly points and streaks, with biometrics kept private
- **Insights** — 30-day history, consistency-by-metric bars, and past AI analyses
- **Light and dark themes** — full palette swap, no flash on load

---

## Screenshots

**Dashboard — before you log anything.** The ring is empty, the log form is open by
default, and Deep Analysis shows the full 2/2 daily allowance.

![Vitalis AI dashboard with no data logged, showing the empty score ring and the metrics log form](docs/screenshots/dashboard-empty.png)

**Dashboard — after logging.** Score 93, band headline, per-metric point breakdown, and
AI recommendations naming the actual weak spot.

![Vitalis AI dashboard scoring 93 out of 100, with metric cards and AI daily recommendations](docs/screenshots/dashboard-scored.png)

**Community leaderboard.** Weekly points and streaks, with a sticky bar showing your own
rank even when you're outside the visible page.

![Vitalis AI community leaderboard ranking users by weekly points and streak](docs/screenshots/leaderboard.png)

**Insights.** Rolling history, with consistency-by-metric bars sorted so the shortest bar
is the thing worth fixing next.

![Vitalis AI insights page showing average score, best day, streak and consistency-by-metric bars](docs/screenshots/insights.png)

---

## How the score works

Five metrics weighted to 100 points. All of it lives in [`lib/scoring.ts`](lib/scoring.ts) — pure, dependency-free, and covered by tests.

| Metric | Points | Rule |
| --- | ---: | --- |
| Steps | 25 | Linear to your step goal, capped — no reward for overshoot |
| Sleep | 25 | **A band, not a maximum**: 7–9 h is full marks; under- *and* over-sleeping taper |
| Screen time | 15 | Full marks at or under budget, decaying to 0 at 3× budget |
| Calorie intake | 20 | **Two-sided**: over- *and* under-eating lose points, against your goal-adjusted target |
| Calories burned | 15 | Linear to your active-burn target, capped |

Two deliberate decisions worth knowing:

- **Undereating is penalised like overeating.** A crash deficit is not a healthier day than a small surplus, so intake is scored on distance from target in either direction.
- **A day with no intake logged scores 0 on that metric**, not full marks — otherwise skipping the field would look like a perfect deficit.

The score is **always computed server-side** in [`app/api/log/route.ts`](app/api/log/route.ts) from your stored profile targets. The client never submits a score, or the leaderboard would be trivially forgeable. The log form shows a live preview using the same engine, so the number never jumps on save.

### Streaks

Consecutive days with a log, recomputed by a Postgres trigger on every insert, update and delete. Today being unlogged doesn't break yesterday's run — a streak survives until the end of the following day.

---

## Weight goals and safety

Onboarding collects height, weight, age, sex and activity level, then [`lib/health.ts`](lib/health.ts) computes **BMR** (Mifflin-St Jeor), **TDEE**, **BMI**, the healthy weight window for your height, a target weight, a safe weekly rate, a timeline, and the daily calorie target that becomes your scoring target.

**The AI writes the narrative around these numbers — it never chooses them.** Guard rails are enforced in code, not in the prompt:

- Weight loss requested while underweight → switched to maintenance, with an advisory to see a professional
- Mass gain requested while obese → switched to maintenance, with an advisory
- Loss clamped to 0.25–1.0 kg/week; lean gain fixed at 0.25 kg/week
- **Daily intake never drops below 1200 kcal** (1500 for men), whatever the arithmetic says

---

## AI analysis and the 2-per-day limit

The **Deep Analysis** button grounds every claim in that day's actual numbers — the model is explicitly forbidden from inventing measurements it wasn't given, or from recalculating the score.

The cap is enforced in **two independent places**:

1. [`app/api/analyze/route.ts`](app/api/analyze/route.ts) checks the count before spending a token and returns `429` when exhausted.
2. A Postgres `BEFORE INSERT` trigger (`enforce_daily_analysis_quota`) is the real ceiling — it holds even if two requests race each other or a caller reaches the table another way.

The onboarding weight-plan narrative is a separate kind and is **exempt** from the quota; it only runs when goals change.

Model output is **zod-validated** before rendering. Anything malformed falls back to a deterministic rule-based writer, so the app is fully usable with no API key at all.

---

## Leaderboard privacy

RLS hides other users' rows entirely, so ranking goes through the `SECURITY DEFINER` function `get_leaderboard()`. It exposes **only** display name, avatar, weekly points and streak — never biometrics, logs or email — and only for users who opted in. Execution is revoked from the `anon` role, so it requires a signed-in session.

Points are the sum of your daily scores over the last 7 days (max 700).

---

## Architecture

```
app/
  login/          Split-panel auth (email + password)
  onboarding/     3-step "Build Your Blueprint" wizard with live plan preview
  dashboard/      Score ring, metric cards, log form, recommendations, deep analysis
  leaderboard/    Podium, ranking table, sticky personal-rank bar
  insights/       30-day history, consistency-by-metric, past analyses
  api/
    log/          Upserts a day, recomputes the score server-side
    analyze/      Quota-limited daily analysis
    plan/         Weight plan + narrative, persists derived targets
lib/
  scoring.ts      The 0-100 engine          (+ scoring.test.ts)
  health.ts       BMR/TDEE/BMI/weight plan  (+ health.test.ts)
  ai/             OpenRouter client, prompts, zod validation, quota
  supabase/       Browser/server/middleware clients, profile helper, row types
supabase/migrations/   Schema, RLS, triggers, leaderboard functions
scripts/dev.mjs        Dev server that opens a browser once the port responds
```

**Design principle:** anything that affects a number — the score, the calorie target, the safe weekly rate, the quota — is deterministic code with tests. The model only ever writes prose *about* those numbers.

---

## Testing

```bash
npm test
```

37 tests over the scoring and health maths, including symmetry of the intake penalty, the sleep band, hostile input (`NaN`, `Infinity`, negatives), streak boundaries, and a property check that **no biometric input can ever produce a sub-1200 kcal recommendation**.

---

## Theming

The UI implements a two-palette Material-style design system. Both palettes are transcribed into CSS variables in [`app/globals.css`](app/globals.css) and swap wholesale on `.dark` — so every Tailwind utility (`bg-surface-container`, `text-on-surface-variant`, …) works in both modes with zero duplication. Type scale, radii and spacing live in [`tailwind.config.ts`](tailwind.config.ts).

The toggle persists to `localStorage`, and an inline script in `<head>` applies it before first paint so there's no flash of the wrong theme.

---

## Disclaimer

Vitalis AI provides general wellness guidance, **not medical advice**. The safety clamps described above reduce obviously harmful output but are not a substitute for a doctor or dietitian.
