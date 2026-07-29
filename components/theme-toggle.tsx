"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "vitalis-theme";

/**
 * Applies the stored theme before first paint. Inlined in <head> so the page
 * never flashes the wrong palette on load.
 */
export function ThemeScript() {
  const script = `
    (function () {
      try {
        var stored = localStorage.getItem('${STORAGE_KEY}');
        var dark = stored ? stored === 'dark'
          : window.matchMedia('(prefers-color-scheme: dark)').matches;
        document.documentElement.classList.toggle('dark', dark);
      } catch (e) {}
    })();
  `;
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}

export function ThemeToggle({ className = "" }: { className?: string }) {
  const [isDark, setIsDark] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains("dark"));
    setMounted(true);
  }, []);

  function toggle() {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem(STORAGE_KEY, next ? "dark" : "light");
    } catch {
      // Private browsing — the toggle still works for this session.
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className={`rounded-full p-2 text-on-surface-variant transition-all hover:bg-on-surface/5 active:scale-95 ${className}`}
    >
      <span className="material-symbols-outlined block">
        {mounted && isDark ? "light_mode" : "dark_mode"}
      </span>
    </button>
  );
}
