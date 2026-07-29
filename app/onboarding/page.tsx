import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getOrCreateProfile } from "@/lib/supabase/profile";
import { OnboardingWizard } from "./wizard";
import { ThemeToggle } from "@/components/theme-toggle";
import Link from "next/link";

export const metadata = { title: "Build Your Blueprint — Vitalis AI" };

export default async function OnboardingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const profile = await getOrCreateProfile(supabase, user);

  return (
    <div className="min-h-screen bg-background">
      <header className="flex h-16 items-center justify-between border-b border-outline-variant/30 bg-surface px-margin-mobile md:px-margin-desktop">
        <Link href="/dashboard" className="font-headline text-[24px] font-extrabold tracking-tighter text-primary md:text-3xl">
          Vitalis AI
        </Link>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          {profile.onboarded && (
            <Link
              href="/dashboard"
              className="rounded-lg px-4 py-2 font-medium text-on-surface-variant hover:bg-surface-container"
            >
              Back to dashboard
            </Link>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-container px-margin-mobile py-10 md:px-margin-desktop">
        <OnboardingWizard profile={profile} />
      </main>
    </div>
  );
}
