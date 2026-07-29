# Setup

Everything needed to get Vitalis AI running locally. For what the app does and how it's built, see [README.md](README.md).

---

## Prerequisites

- **Node.js 20+** (developed on 24.17)
- A free **Supabase** project — [supabase.com](https://supabase.com)
- Optionally an **OpenRouter** key — [openrouter.ai/keys](https://openrouter.ai/keys)

---

## 1. Install

```bash
npm install
cp .env.example .env.local
```

Put real values in **`.env.local`**, never in `.env.example`. `.env.example` is deliberately *un*-ignored by `.gitignore` (the `!.env.example` rule) so that it gets committed — anything you paste there ends up in git.

---

## 2. Supabase

Create a project, then open the **SQL Editor** and run every file in [`supabase/migrations/`](supabase/migrations/) **in filename order**:

| Migration | What it does |
| --- | --- |
| `0001_init.sql` | Tables, RLS policies, streak trigger, AI quota trigger, leaderboard functions, signup trigger |
| `0002_restrict_leaderboard_to_authenticated.sql` | Revokes leaderboard access from the `anon` role |
| `0003_backfill_missing_profiles.sql` | Creates profiles for any auth users that predate the signup trigger |
| `0004_repair_rls_policies.sql` | Idempotently re-creates all RLS policies — run this if anything below misbehaves |

> **Run them one file at a time and confirm each succeeded.** If a statement fails partway (commonly `create type … already exists` when re-running), Postgres aborts the *rest of the script* silently. A half-applied `0001` is the single most common cause of problems here — see [Troubleshooting](#troubleshooting).

Then copy from **Project Settings → API**:

- **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
- **anon public** key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`

The anon/publishable key is safe in client-side code — every table is behind Row Level Security.

### Turn off email confirmation (local dev)

**Authentication → Sign In / Providers → Email → Confirm email → off → Save**

Direct link: `https://supabase.com/dashboard/project/<your-project-ref>/auth/providers`

Without this, new signups must click a confirmation link before their first sign-in. It is **not retroactive** — to confirm an account created earlier:

```sql
update auth.users
set email_confirmed_at = now()
where email = 'your@email.com'
  and email_confirmed_at is null;
```

**Re-enable it before deploying anywhere public**, or anyone can register under an address they don't own.

---

## 3. OpenRouter (optional)

```bash
OPENROUTER_API_KEY=sk-or-v1-…
OPENROUTER_MODEL=anthropic/claude-3.5-sonnet
```

**The app runs fine without a key.** Every AI surface falls back to a deterministic rule-based writer, and the UI tells you it did.

Note that many `:free` models ignore `response_format: json_object`. The client strips markdown fences and brace-matches as a fallback, then zod-validates the result — so a non-compliant model degrades to the rule-based writer rather than breaking the page. If you never see real AI output, that's usually why.

---

## Environment variables

| Variable | Required | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | yes | Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | anon / publishable key |
| `OPENROUTER_API_KEY` | no | Server-only. Omit for the rule-based fallback |
| `OPENROUTER_MODEL` | no | Defaults to `anthropic/claude-3.5-sonnet` |
| `OPENROUTER_BASE_URL` | no | Defaults to the OpenRouter API |
| `NEXT_PUBLIC_SITE_URL` | no | OpenRouter attribution header. Match your actual port |

If both `.env` and `.env.local` exist, **`.env.local` wins**. Keeping both in sync is a footgun — prefer just `.env.local`.

---

## Running

```bash
npm run dev         # starts on :3001 and opens your browser
npm run dev:plain   # starts on :3001, no browser
PORT=4000 npm run dev
```

`npm run dev` goes through [`scripts/dev.mjs`](scripts/dev.mjs), which polls the port until the server actually responds before opening a browser — Next has no `--open` flag, and opening immediately races the first compile.

## Commands

```bash
npm run build      # production build
npm start          # serve the production build on :3001
npm test           # 37 tests over the scoring and health maths
npm run typecheck  # tsc --noEmit
```

---

## Troubleshooting

### Blank page that loads forever, logs full of `GET /dashboard 307`

A partially-applied `0001`. If the `own profile: read` RLS policy is missing, your profile row exists but cannot be read, and the app bounces between `/dashboard` and `/login` indefinitely.

**Fix:** run `0004_repair_rls_policies.sql`. Its final query should report:

```
ai_analyses  2
daily_logs   4
profiles     3
```

Anything lower means policies are still missing.

### `Could not create your profile: duplicate key value violates … profiles_pkey`

Same root cause. Postgres evaluates RLS `WITH CHECK` *before* the unique index write, so a duplicate-key error proves your session is valid and the row exists — it is the **read** policy that is absent. Run `0004`.

### `Your profile row already exists but is not readable`

The explicit version of the above. Run `0004`.

### Streaks stuck at 0, or the 2/day AI cap not enforced

Also symptoms of a half-applied `0001` — the triggers never got created. Re-run `0001` from the top, watching for errors on each statement.

### `EADDRINUSE: address already in use :::3001`

A previous Next.js worker is still holding the port. Ctrl+C in a real terminal shuts down cleanly, but a killed parent process can orphan the worker:

```powershell
Get-NetTCPConnection -LocalPort 3001 -State Listen |
  ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
```

### Build fails with `Cannot find module … .next/server/…`

Stale or mid-sync build artifacts. This project lives under OneDrive, which can move files during a build:

```bash
rm -rf .next && npm run build
```

Excluding `.next` from OneDrive sync avoids it entirely.

### AI output always looks generic

You are getting the rule-based fallback. Check `OPENROUTER_API_KEY` is set in `.env.local` (not `.env.example`), and try a non-`:free` model — the dashboard shows a note whenever it degrades.
