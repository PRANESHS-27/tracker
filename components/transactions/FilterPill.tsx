"use client";
import { X } from "lucide-react";
import clsx from "clsx";

/* ---------------------------------------------------------------------------
 * FilterPill
 * ---------------------------------------------------------------------------
 * A small chip that displays an active filter and lets the user dismiss
 * it with a single click. Used in the active-filter row above the
 * transactions list. Each pill knows what it's filtering on (a label)
 * and what to put back in the URL when the user clears it.
 * ---------------------------------------------------------------------------
 */

export function FilterPill({
  label,
  onClear,
  tone = "default",
}: {
  label: string;
  onClear: () => void;
  tone?: "default" | "primary";
}) {
  return (
    <button
      type="button"
      onClick={onClear}
      className={clsx(
        "group inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
        tone === "primary"
          ? "border-primary-200 bg-primary-tint text-primary-700 hover:bg-primary-100/60 dark:text-primary-300"
          : "border-border bg-bg-soft text-ink-soft hover:bg-primary-tint hover:text-ink"
      )}
      aria-label={`Clear filter: ${label}`}
    >
      {label}
      <X
        className="h-3 w-3 opacity-60 transition-opacity group-hover:opacity-100"
        strokeWidth={2.5}
      />
    </button>
  );
}
