# Deploying to Vercel

Step-by-step deployment for Vitalis AI. Assumes the app already runs locally — if not, start with [SETUP.md](SETUP.md).

Repo: `https://github.com/Mrishi712/health-routine`

---

## Before you start: three things that will bite you

Read these now, not after the first failed deploy.

1. **Re-enable email confirmation.** Local setup told you to turn it off. If it stays off in production, **anyone can register under an email address they don't own**. Turn it back on in step 4.
2. **Rotate your OpenRouter key** if it has ever been pasted into a chat, a screenshot, or a committed file. Deployment is a good moment to do it — [openrouter.ai/keys](https://openrouter.ai/keys).
3. **Never put secrets in `.env.example`.** It is committed to git on purpose. Real values belong in `.env.local` (ignored) and in Vercel's environment variables.

---

## 1. Push the code to GitHub

Your working branch is `v1_routine` and most files are still untracked.

```bash
git add .
git status          # confirm .env and .env.local are NOT listed
git commit -m "Vitalis AI: health scoring, AI analysis, streaks, leaderboard"
git push -u origin v1_routine
```

`git status` must not show `.env` or `.env.local`. Both are covered by `.gitignore`; if either appears, stop and fix it before pushing.

You can deploy directly from `v1_routine`, or merge to `main` first:

```bash
git checkout main && git merge v1_routine && git push origin main
```

Whichever branch you deploy becomes your Production branch in step 3.

---

## 2. Prepare the database

**Decide first: one Supabase project, or two?**

- **Simplest** — reuse your existing project for production. Local and live share data.
- **Recommended** — create a second Supabase project for production, so test logs never pollute the real leaderboard.

If you create a new project, run **every file** in [`supabase/migrations/`](supabase/migrations/) against it, in filename order (`0001` → `0004`). See [SETUP.md](SETUP.md#2-supabase) — including the warning that a failed statement silently aborts the rest of the script.

Either way, confirm the RLS policies are all present by running the verification query at the end of `0004_repair_rls_policies.sql`. Expect:

```
ai_analyses  2
daily_logs   4
profiles     3
```

Also confirm `0002_restrict_leaderboard_to_authenticated.sql` has been applied — without it, anyone holding the publishable key can read the whole leaderboard.

---

## 3. Create the Vercel project

1. Go to [vercel.com/new](https://vercel.com/new) and sign in with GitHub.
2. **Import** `Mrishi712/health-routine`. Grant repo access if prompted.
3. Vercel auto-detects **Next.js** — leave Framework Preset, Build Command (`next build`), Output Directory and Install Command at their defaults.
4. **Root Directory:** leave as `./`.
5. Set **Production Branch** to the branch you pushed (`v1_routine` or `main`) under **Settings → Git** if it isn't already.
6. Add the environment variables below **before** clicking Deploy.

### Environment variables

Add each under **Settings → Environment Variables**, ticking **Production**, **Preview** and **Development**.

| Name | Value | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<ref>.supabase.co` | From Supabase → Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | your anon / publishable key | Safe to expose; RLS protects every table |
| `OPENROUTER_API_KEY` | `sk-or-v1-…` | **Server-only. Never prefix with `NEXT_PUBLIC_`** |
| `OPENROUTER_MODEL` | e.g. `anthropic/claude-3.5-sonnet` | Optional |
| `OPENROUTER_BASE_URL` | `https://openrouter.ai/api/v1` | Optional |
| `NEXT_PUBLIC_SITE_URL` | `https://<your-app>.vercel.app` | Cosmetic — see below. No trailing slash |

> **`NEXT_PUBLIC_SITE_URL` does not affect authentication.** It is used in exactly one
> place — the `HTTP-Referer` attribution header sent to OpenRouter
> ([`lib/ai/openrouter.ts`](lib/ai/openrouter.ts)). Getting it wrong only shows a
> misleading referrer in your OpenRouter dashboard.
>
> Auth redirects come from **Supabase's URL Configuration** (step 4), and the
> email-confirmation callback derives its origin from the incoming request
> ([`app/auth/callback/route.ts`](app/auth/callback/route.ts)), so it adapts to whatever
> domain serves it.
>
> **Which Vercel URL?** Use the stable production alias, shaped
> `<project>-<team-slug>.vercel.app`. Do **not** use a URL containing a deployment hash
> (`<project>-a1b2c3d4-<team>.vercel.app`) — those are pinned to one deployment and go
> stale on the next push.

Anything prefixed `NEXT_PUBLIC_` is **inlined into the browser bundle**. `OPENROUTER_API_KEY` must never carry that prefix, or you publish your key to every visitor.

7. Click **Deploy** and wait for the build.

---

## 4. Point Supabase at your live domain

**This is the step that actually controls auth on the live site** — not the
`NEXT_PUBLIC_SITE_URL` variable above. In the Supabase dashboard:

**Authentication → URL Configuration**

- **Site URL:** `https://<your-app>.vercel.app`
- **Redirect URLs:** add both
  - `https://<your-app>.vercel.app/**`
  - `http://localhost:3001/**` (so local dev keeps working)

Without these, confirmation links redirect to `localhost` and sign-in silently fails on the live site.

**Authentication → Sign In / Providers → Email**

- Turn **Confirm email** back **on**. This is the one from the warnings at the top.

---

## 5. Verify the deployment

Walk the whole flow on the live URL:

- [ ] `/` redirects to `/login`
- [ ] Sign up with a real address — the confirmation email arrives and its link returns you to the **Vercel domain**, not localhost
- [ ] After confirming, you land on `/onboarding`
- [ ] The blueprint wizard shows a live target weight, timeline and calorie target as you type
- [ ] Submitting the wizard lands you on `/dashboard`
- [ ] Logging a day produces a score, and the ring matches the per-metric points
- [ ] **Deep Analysis** returns real AI copy and the counter drops 2/2 → 1/2
- [ ] Running it twice more is refused with the quota message — the third attempt must fail
- [ ] `/leaderboard` lists you; `/insights` shows the logged day
- [ ] The light/dark toggle works and survives a reload

If Deep Analysis returns generic-sounding copy, you're on the rule-based fallback — check `OPENROUTER_API_KEY` in Vercel and redeploy.

---

## 6. Custom domain (optional)

**Settings → Domains → Add**, then follow the DNS instructions.

After it resolves, **update `NEXT_PUBLIC_SITE_URL` and the Supabase Site URL / Redirect URLs** to the new domain and redeploy. Skipping this breaks auth redirects.

---

## Redeploying

Every push to the production branch deploys automatically. Pull requests get preview URLs.

**Changing an environment variable does not redeploy.** After editing one, go to **Deployments → ⋯ → Redeploy**, or push a commit.

---

## Notes and gotchas

**The `start` script is ignored.** `package.json` has `next start -p 3001` for local use; Vercel runs its own serverless runtime and never calls it. If you later deploy to a host that injects `$PORT` (Railway, Render, Fly, Docker), drop the `-p 3001` — the flag overrides `$PORT` and the host's health check will fail.

**Migrations are not automatic.** There is no migration step in the build. Any new file in `supabase/migrations/` must be run by hand in the SQL editor.

**The AI quota resets at midnight UTC**, not in the user's local timezone. `log_date` is a UTC date throughout, so a user in UTC+13 gets a fresh allowance mid-afternoon. Fine for now; worth revisiting if you add timezone support.

**Serverless region vs database region.** Every page hits Supabase. If latency feels poor, set the function region under **Settings → Functions** to match your Supabase project's region.

**Cold starts.** On the Hobby plan the first request after idle is slow. The dashboard, leaderboard and insights pages are all `force-dynamic` — they must be, since they render per-user data — so they can't be cached at the edge.

**`.next` build failures** seen locally (`Cannot find module …`) are a OneDrive sync artefact and do not occur on Vercel.

---

## Rolling back

**Deployments →** pick the last good one **→ ⋯ → Promote to Production.** Instant, no rebuild.

Database changes do not roll back with it. If a bad migration is involved, reverse it by hand in the SQL editor.
