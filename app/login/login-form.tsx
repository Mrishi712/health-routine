"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Mode = "signin" | "signup";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next") ?? "/dashboard";

  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setNotice(null);

    const supabase = createClient();

    if (mode === "signup") {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: name || email.split("@")[0] } },
      });

      if (signUpError) {
        setError(signUpError.message);
        setPending(false);
        return;
      }

      // With email confirmation on, there is no session until the link is clicked.
      if (!data.session) {
        setNotice("Check your inbox to confirm your email, then sign in.");
        setMode("signin");
        setPending(false);
        return;
      }

      router.push("/onboarding");
      router.refresh();
      return;
    }

    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    if (signInError) {
      setError(signInError.message);
      setPending(false);
      return;
    }

    router.push(next);
    router.refresh();
  }

  return (
    <div className="w-full max-w-md rounded-xl border border-outline-variant/30 bg-surface-container-lowest p-8 shadow-card">
      <div className="mb-8 text-center">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-lg bg-primary text-on-primary">
          <span className="material-symbols-outlined text-[28px]">monitor_heart</span>
        </div>
        <h2 className="font-headline text-headline-md text-on-surface">
          {mode === "signin" ? "Welcome Back" : "Create your account"}
        </h2>
        <p className="mt-1 text-body-md text-on-surface-variant">
          {mode === "signin"
            ? "Enter your details to access your dashboard"
            : "Start tracking your daily health score"}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {mode === "signup" && (
          <div>
            <label htmlFor="name" className="label-caps mb-2 block">
              Display name
            </label>
            <input
              id="name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Alex Rivera"
              autoComplete="name"
              className="field"
            />
          </div>
        )}

        <div>
          <label htmlFor="email" className="label-caps mb-2 block">
            Email address
          </label>
          <input
            id="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
            autoComplete="email"
            className="field"
          />
        </div>

        <div>
          <label htmlFor="password" className="label-caps mb-2 block">
            Password
          </label>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              className="field pr-12"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-outline hover:text-on-surface"
            >
              <span className="material-symbols-outlined text-[20px]">
                {showPassword ? "visibility_off" : "visibility"}
              </span>
            </button>
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-lg border border-error/30 bg-error/10 px-4 py-3 text-body-md text-error"
          >
            {error}
          </p>
        )}
        {notice && (
          <p className="rounded-lg border border-secondary/30 bg-secondary/10 px-4 py-3 text-body-md text-secondary">
            {notice}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-3.5 font-semibold text-on-primary transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
        >
          {pending ? "Working…" : mode === "signin" ? "Sign In" : "Create Account"}
          {!pending && <span className="material-symbols-outlined text-[20px]">arrow_forward</span>}
        </button>
      </form>

      <p className="mt-8 text-center text-body-md text-on-surface-variant">
        {mode === "signin" ? "New to Vitalis AI? " : "Already have an account? "}
        <button
          type="button"
          onClick={() => {
            setMode(mode === "signin" ? "signup" : "signin");
            setError(null);
            setNotice(null);
          }}
          className="font-bold text-primary hover:underline"
        >
          {mode === "signin" ? "Create Account" : "Sign in"}
        </button>
      </p>
    </div>
  );
}
