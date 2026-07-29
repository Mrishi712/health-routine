import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { getOrCreateProfile } from "@/lib/supabase/profile";
import { AppShell, Avatar } from "@/components/app-shell";
import type { LeaderboardRow, MyRank } from "@/lib/supabase/types";

export const metadata = { title: "Community Leaderboard — Vitalis AI" };
export const dynamic = "force-dynamic";

const PODIUM_STYLES = [
  { height: "h-40", bg: "bg-gradient-to-b from-amber-400 to-amber-500", badge: "bg-amber-400 text-amber-950" },
  { height: "h-32", bg: "bg-gradient-to-b from-slate-300 to-slate-400", badge: "bg-slate-300 text-slate-800" },
  { height: "h-24", bg: "bg-gradient-to-b from-orange-400 to-orange-600", badge: "bg-orange-400 text-orange-950" },
];

export default async function LeaderboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const profile = await getOrCreateProfile(supabase, user);
  if (!profile.onboarded) redirect("/onboarding");

  const [{ data: rows, error }, { data: myRankRows }] = await Promise.all([
    supabase.rpc("get_leaderboard", { p_limit: 50 }),
    supabase.rpc("get_my_rank"),
  ]);

  const leaderboard = (rows ?? []) as LeaderboardRow[];
  const myRank = ((myRankRows ?? []) as MyRank[])[0] ?? null;
  const podium = leaderboard.slice(0, 3);
  const rest = leaderboard.slice(3);

  return (
    <AppShell profile={profile} active="/leaderboard">
      <div className="mx-auto max-w-container pb-24">
        <header className="mb-10">
          <h1 className="mb-1 font-headline text-headline-lg text-on-surface">Community Leaderboard</h1>
          <p className="text-body-lg text-on-surface-variant">
            Top performers by health score points earned this week.
          </p>
        </header>

        {error && (
          <p className="mb-6 rounded-lg border border-error/30 bg-error/10 px-4 py-3 text-body-md text-error">
            Could not load the leaderboard: {error.message}
          </p>
        )}

        {leaderboard.length === 0 ? (
          <div className="rounded-xl border border-outline-variant/30 bg-surface-container p-10 text-center">
            <span className="material-symbols-outlined mb-3 text-[40px] text-outline">groups</span>
            <p className="font-headline text-title-md text-on-surface">No rankings yet</p>
            <p className="mt-1 text-body-md text-on-surface-variant">
              Log a day of metrics to put yourself on the board.
            </p>
          </div>
        ) : (
          <>
            {/* Podium */}
            {podium.length >= 3 && (
              <section className="mb-12 flex items-end justify-center gap-3 sm:gap-6" aria-label="Top three">
                {[podium[1], podium[0], podium[2]].map((entry, displayIndex) => {
                  // Visual order is 2nd, 1st, 3rd; styles are indexed by real rank.
                  const realIndex = displayIndex === 0 ? 1 : displayIndex === 1 ? 0 : 2;
                  const style = PODIUM_STYLES[realIndex];
                  return (
                    <div key={entry.user_id} className="flex w-24 flex-col items-center sm:w-36">
                      <div className="relative mb-3">
                        <div
                          className={`h-16 w-16 overflow-hidden rounded-full border-4 sm:h-20 sm:w-20 ${
                            realIndex === 0 ? "border-amber-400" : "border-surface-container-highest"
                          }`}
                        >
                          <Avatar profile={entry} size={80} />
                        </div>
                        <span
                          className={`absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full text-body-md font-bold ${style.badge}`}
                        >
                          {realIndex + 1}
                        </span>
                      </div>
                      <div
                        className={`flex w-full flex-col items-center justify-center rounded-t-lg px-2 py-3 text-white ${style.height} ${style.bg}`}
                      >
                        <p className="truncate text-center text-body-md font-bold">{entry.display_name}</p>
                        <p className="font-metric text-body-md font-bold">{entry.weekly_points} pts</p>
                      </div>
                    </div>
                  );
                })}
              </section>
            )}

            {/* Table */}
            <section className="overflow-hidden rounded-xl border border-outline-variant/30 bg-surface-container-lowest shadow-card">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px]">
                  <thead className="bg-surface-container">
                    <tr className="text-left">
                      <th scope="col" className="label-caps px-6 py-4">Rank</th>
                      <th scope="col" className="label-caps px-6 py-4">User</th>
                      <th scope="col" className="label-caps px-6 py-4 text-right">Points</th>
                      <th scope="col" className="label-caps px-6 py-4 text-right">Best</th>
                      <th scope="col" className="label-caps px-6 py-4 text-right">Streak</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(rest.length > 0 ? rest : leaderboard).map((entry) => (
                      <tr
                        key={entry.user_id}
                        className={`border-t border-outline-variant/30 transition-colors ${
                          entry.is_me ? "bg-primary/10" : "hover:bg-surface-container/60"
                        }`}
                      >
                        <td className="px-6 py-4 font-metric font-semibold text-on-surface-variant">
                          {String(entry.rank).padStart(2, "0")}
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full">
                              <Avatar profile={entry} size={36} />
                            </div>
                            <span className="font-medium text-on-surface">
                              {entry.display_name}
                              {entry.is_me && <span className="ml-2 text-body-md text-primary">(You)</span>}
                            </span>
                          </div>
                        </td>
                        <td className="px-6 py-4 text-right font-metric font-bold text-primary">
                          {entry.weekly_points}
                        </td>
                        <td className="px-6 py-4 text-right font-metric text-on-surface-variant">
                          {entry.best_score}
                        </td>
                        <td className="px-6 py-4 text-right font-metric font-bold text-secondary">
                          {entry.streak}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <p className="mt-4 text-body-md text-on-surface-variant">
              Points are the sum of your daily health scores over the last 7 days (max 700). Only display name,
              points and streak are shared — your biometrics and logs stay private.
            </p>
          </>
        )}

        {/* Sticky personal rank bar */}
        {myRank && (
          <div className="fixed bottom-16 left-0 z-40 w-full border-t border-outline-variant/30 bg-primary/10 backdrop-blur-xl md:bottom-0 md:pl-64">
            <div className="mx-auto flex max-w-container items-center justify-between gap-4 px-margin-mobile py-4 md:px-margin-desktop">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary font-metric font-bold text-on-primary">
                  {myRank.rank}
                </span>
                <div>
                  <p className="label-caps text-primary">Your rank</p>
                  <p className="font-semibold text-on-surface">
                    {myRank.display_name} <span className="text-on-surface-variant">(You)</span>
                  </p>
                </div>
              </div>
              <div className="flex gap-6 text-right">
                <div>
                  <p className="label-caps">Points</p>
                  <p className="font-metric text-title-md font-bold text-on-surface">{myRank.weekly_points}</p>
                </div>
                <div>
                  <p className="label-caps">Streak</p>
                  <p className="font-metric text-title-md font-bold text-secondary">{myRank.streak}</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
