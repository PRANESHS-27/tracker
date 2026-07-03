"use client";
import { Monitor, Moon, Sun } from "lucide-react";
import clsx from "clsx";
import { useTheme, type ThemeMode } from "./ThemeProvider";

/* ---------------------------------------------------------------------------
 * ThemeToggle
 * ---------------------------------------------------------------------------
 * Three-button segmented control: light / dark / system. Lives in the Topbar
 * between the currency selector and the profile dropdown. The active mode is
 * shown with a primary-tinted background; the others stay neutral.
 *
 * The icons are 16px (h-4 w-4) — small enough to sit alongside the Select
 * without pushing the topbar height up. Each button has an aria-label so
 * screen readers announce the choice; the visible `title` attribute gives
 * sighted users a tooltip on hover.
 *
 * NOTE: the segmented control is a `<div role="group">` with three
 * `<button type="button">` children. Using real <button>s (not divs) means
 * keyboard nav (Tab + Enter/Space) works out of the box without us having
 * to wire onKeyDown handlers.
 * ---------------------------------------------------------------------------
 */

const OPTIONS: { mode: ThemeMode; label: string; icon: React.ReactNode }[] = [
  { mode: "light", label: "Light", icon: <Sun className="h-4 w-4" /> },
  { mode: "dark", label: "Dark", icon: <Moon className="h-4 w-4" /> },
  { mode: "system", label: "System", icon: <Monitor className="h-4 w-4" /> },
];

export function ThemeToggle() {
  const { mode, setMode } = useTheme();
  return (
    <div
      role="group"
      aria-label="Theme"
      className="flex h-9 items-center gap-0.5 rounded-xl border border-primary-100 bg-bg-soft p-0.5"
    >
      {OPTIONS.map((opt) => {
        const active = mode === opt.mode;
        return (
          <button
            key={opt.mode}
            type="button"
            onClick={() => setMode(opt.mode)}
            aria-label={opt.label}
            aria-pressed={active}
            title={opt.label}
            className={clsx(
              "inline-flex h-8 w-8 items-center justify-center rounded-lg transition-all duration-200 ease-smooth",
              active
                ? "bg-white text-primary-700 shadow-soft dark:bg-surface-2 dark:text-primary-300"
                : "text-ink-soft hover:bg-primary-50/60 hover:text-ink dark:hover:bg-primary-tint dark:hover:text-ink"
            )}
          >
            {opt.icon}
          </button>
        );
      })}
    </div>
  );
}
