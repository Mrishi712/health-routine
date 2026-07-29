import Link from "next/link";
import { ThemeToggle } from "./theme-toggle";
import type { Profile } from "@/lib/supabase/types";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: "dashboard" },
  { href: "/leaderboard", label: "Community", icon: "group" },
  { href: "/insights", label: "Insights", icon: "psychology" },
] as const;

function Avatar({ profile, size = 40 }: { profile: Pick<Profile, "display_name" | "avatar_url">; size?: number }) {
  const initials = profile.display_name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  if (profile.avatar_url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={profile.avatar_url}
        alt={profile.display_name}
        width={size}
        height={size}
        className="h-full w-full rounded-full object-cover"
      />
    );
  }

  return (
    <span className="flex h-full w-full items-center justify-center rounded-full bg-primary-container font-metric text-body-md font-bold text-on-primary-container">
      {initials || "?"}
    </span>
  );
}

export function AppShell({
  profile,
  active,
  children,
}: {
  profile: Profile;
  active: (typeof NAV)[number]["href"];
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-background">
      {/* Top app bar */}
      <header className="fixed top-0 z-50 flex h-16 w-full items-center justify-between border-b border-outline-variant/30 bg-surface/80 px-margin-mobile shadow-sm backdrop-blur-xl md:px-margin-desktop">
        <div className="flex items-center gap-3">
          <Link href="/dashboard" className="font-headline text-[24px] font-extrabold tracking-tighter text-primary md:text-3xl">
            Vitalis AI
          </Link>
          <nav className="ml-10 hidden gap-6 md:flex">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={
                  active === item.href
                    ? "border-b-2 border-primary py-1 font-bold text-primary"
                    : "rounded-lg px-3 py-1 font-medium text-on-surface-variant transition-colors hover:bg-on-surface/5"
                }
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2 md:gap-4">
          <ThemeToggle />
          <Link
            href="/insights"
            aria-label="Insights"
            className="hidden rounded-full p-2 text-on-surface-variant transition-all hover:bg-on-surface/5 active:scale-95 sm:block"
          >
            <span className="material-symbols-outlined block">notifications</span>
          </Link>
          <div className="h-10 w-10 overflow-hidden rounded-full border-2 border-primary-container">
            <Avatar profile={profile} />
          </div>
        </div>
      </header>

      {/* Desktop sidebar */}
      <aside className="fixed left-0 top-16 z-40 hidden h-[calc(100vh-64px)] w-64 flex-col gap-2 border-r border-outline-variant/20 bg-surface-container-low p-gutter md:flex">
        <nav className="flex flex-grow flex-col gap-2">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={
                active === item.href
                  ? "flex items-center gap-3 rounded-lg bg-primary p-3 font-semibold text-on-primary"
                  : "flex items-center gap-3 rounded-lg p-3 text-on-surface-variant transition-all hover:translate-x-1 hover:bg-surface-container"
              }
            >
              <span className="material-symbols-outlined">{item.icon}</span>
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>

        <div className="mt-auto flex flex-col gap-2">
          <div className="mb-4 rounded-xl bg-tertiary-container p-4 text-on-tertiary-container shadow-lg shadow-tertiary/10">
            <p className="label-caps mb-1 text-on-tertiary-container/80">Current streak</p>
            <p className="mb-1 font-metric text-[28px] font-bold leading-none">
              {profile.current_streak} {profile.current_streak === 1 ? "day" : "days"}
            </p>
            <p className="text-body-md opacity-80">Longest: {profile.longest_streak}</p>
          </div>

          <Link
            href="/onboarding"
            className="flex items-center gap-3 rounded-lg p-3 text-on-surface-variant transition-all hover:bg-surface-container"
          >
            <span className="material-symbols-outlined">tune</span>
            <span>Goals</span>
          </Link>

          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="flex w-full items-center gap-3 rounded-lg p-3 text-on-surface-variant transition-all hover:bg-surface-container"
            >
              <span className="material-symbols-outlined">logout</span>
              <span>Logout</span>
            </button>
          </form>
        </div>
      </aside>

      <main className="min-h-screen px-margin-mobile pb-24 pt-24 md:pb-8 md:pl-72 md:pr-margin-desktop">
        {children}
      </main>

      {/* Mobile bottom nav — primary actions kept in the thumb zone */}
      <nav className="fixed bottom-0 z-50 flex w-full items-center justify-around border-t border-outline-variant/30 bg-surface/90 py-2 backdrop-blur-xl md:hidden">
        {NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`flex flex-col items-center gap-0.5 rounded-lg px-4 py-1.5 ${
              active === item.href ? "text-primary" : "text-on-surface-variant"
            }`}
          >
            <span className={`material-symbols-outlined ${active === item.href ? "filled" : ""}`}>
              {item.icon}
            </span>
            <span className="text-[11px] font-medium">{item.label}</span>
          </Link>
        ))}
        <Link href="/onboarding" className="flex flex-col items-center gap-0.5 px-4 py-1.5 text-on-surface-variant">
          <span className="material-symbols-outlined">tune</span>
          <span className="text-[11px] font-medium">Goals</span>
        </Link>
      </nav>
    </div>
  );
}

export { Avatar };
