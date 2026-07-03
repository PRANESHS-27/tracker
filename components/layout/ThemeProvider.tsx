"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

/* ---------------------------------------------------------------------------
 * ThemeProvider
 * ---------------------------------------------------------------------------
 * Owns the user's theme preference ("light" / "dark" / "system"), mirrors it
 * onto `document.documentElement.classList` so the `dark:` Tailwind variants
 * and the CSS variables in globals.css resolve correctly, and persists the
 * choice to localStorage under the key `mintly:theme:v1`.
 *
 * `system` mode listens to the OS-level `prefers-color-scheme` change event
 * so the page flips live when the OS theme changes (e.g. a Mac user toggling
 * dark mode in System Settings). `light` and `dark` modes are sticky.
 *
 * A pre-paint inline script in app/layout.tsx does the same flip BEFORE first
 * paint, so the page never renders in the wrong theme (no FOUC). The
 * ThemeProvider exists for the live UI (the toggle, the listener, and the
 * context that components consume). The two never disagree because both
 * read/write the same `mintly:theme:v1` key.
 */

const STORAGE_KEY = "mintly:theme:v1";

export type ThemeMode = "light" | "dark" | "system";

type Persisted = { mode: ThemeMode };

type ThemeContextValue = {
  mode: ThemeMode;
  setMode: (m: ThemeMode) => void;
  /** The mode after resolving `system` against the OS. Useful for the toggle
   * to highlight the current effective mode. */
  resolved: "light" | "dark";
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readPersisted(): Persisted | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Persisted;
    if (parsed && (parsed.mode === "light" || parsed.mode === "dark" || parsed.mode === "system")) {
      return parsed;
    }
  } catch {
    /* ignore — corrupted value, fall through */
  }
  return null;
}

function writePersisted(p: Persisted) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    /* localStorage unavailable (private mode, etc.) — silently ignore */
  }
}

/** Resolve a stored mode against the OS preference. */
function resolve(mode: ThemeMode): "light" | "dark" {
  if (mode === "system") {
    if (typeof window === "undefined") return "light";
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return mode;
}

/** Apply the resolved theme to <html> via the `dark` class. Idempotent. */
function applyToHtml(resolved: "light" | "dark") {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (resolved === "dark") root.classList.add("dark");
  else root.classList.remove("dark");
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // Initialize to "system" so SSR and the first client render agree.
  // The pre-paint script in app/layout.tsx has already flipped the
  // class on <html> if the user previously chose dark, so visually
  // there is no mismatch. On hydration, the effect below re-reads
  // localStorage and reconciles state.
  const [mode, setModeState] = useState<ThemeMode>("system");
  const [resolved, setResolved] = useState<"light" | "dark">("light");

  // Hydrate from localStorage on mount. We can't do this during render
  // (it's a side effect, and the value is unavailable on the server).
  useEffect(() => {
    const persisted = readPersisted();
    const initial: ThemeMode = persisted?.mode ?? "system";
    setModeState(initial);
    const r = resolve(initial);
    setResolved(r);
    applyToHtml(r);
  }, []);

  // System-mode listener: when the OS preference changes, re-resolve
  // and re-apply. Other modes ignore OS changes.
  useEffect(() => {
    if (mode !== "system") return;
    const mql = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      const r = resolve("system");
      setResolved(r);
      applyToHtml(r);
    };
    // `addEventListener` is the modern API; `addListener` is the legacy
    // Safari < 14 path. Including both is harmless.
    if (mql.addEventListener) mql.addEventListener("change", onChange);
    else mql.addListener(onChange);
    return () => {
      if (mql.removeEventListener) mql.removeEventListener("change", onChange);
      else mql.removeListener(onChange);
    };
  }, [mode]);

  const setMode = useCallback((m: ThemeMode) => {
    setModeState(m);
    const r = resolve(m);
    setResolved(r);
    applyToHtml(r);
    writePersisted({ mode: m });
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({ mode, setMode, resolved }),
    [mode, setMode, resolved]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    // Outside the provider (shouldn't happen — the root layout always wraps
    // with ThemeProvider). Return a safe "light" default so a stray
    // component doesn't crash.
    return { mode: "light", setMode: () => {}, resolved: "light" };
  }
  return ctx;
}
