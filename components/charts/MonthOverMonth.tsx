"use client";
import { ArrowDown, ArrowRight, ArrowUp, Minus } from "lucide-react";
import clsx from "clsx";
import { useCurrency } from "@/components/layout/CurrencyProvider";
import { formatMoney } from "@/lib/money";
import type { CategoryMonthComparison } from "@/lib/analytics";

// ---------------------------------------------------------------------------
// MonthOverMonth — per-category MoM comparison
// ---------------------------------------------------------------------------
// Renders one row per category the user spent in EITHER this month or
// last month. Each row shows:
//   - category name + color swatch
//   - this-month amount (right-aligned, primary)
//   - last-month amount (smaller, muted, in parentheses)
//   - delta badge: green ▼ when spent LESS (good), red ▲ when spent MORE
//     (bad), gray — when unchanged. The sign convention is the
//     user-friendly one — lower spend reads as "down is good".
//
// Each row is a button that opens a category detail modal (handled by
// the parent — we just call `onSelect(row)`). The cursor and hover
// affordance makes the click target obvious. Disabled if `onSelect` is
// not passed (so the same component can be reused in non-interactive
// contexts if needed).
//
// The component is purely presentational: it gets a pre-sorted array
// from `categoryMonthComparison` in `lib/analytics.ts` and just renders.
// Empty-state copy is intentionally distinct from the chart card so the
// two don't get confused in screenshots.

export function MonthOverMonthImpl({
  data,
  lastMonthLabel,
  thisMonthLabel,
  onSelect,
}: {
  data: CategoryMonthComparison[];
  lastMonthLabel: string;
  thisMonthLabel: string;
  onSelect?: (row: CategoryMonthComparison) => void;
}) {
  const { currency } = useCurrency();
  if (data.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-ink-soft">
        No spending in {thisMonthLabel} or {lastMonthLabel} yet.
      </p>
    );
  }
  return (
    <div>
      <div className="mb-2 grid grid-cols-[1fr_auto_auto] items-center gap-3 px-1 text-[10px] uppercase tracking-wide text-ink-soft sm:grid-cols-[1fr_auto_auto_auto]">
        <span>Category</span>
        <span className="hidden text-right sm:inline">{lastMonthLabel}</span>
        <span className="text-right">{thisMonthLabel}</span>
        <span className="text-right">Change</span>
      </div>
      <ul className="divide-y divide-primary-100 rounded-xl border border-primary-100 dark:divide-border dark:border-border">
        {data.map((row) => {
          // `deltaMinor` is signed: positive = spent more, negative = less.
          // The UI badge uses the user-friendly "less is good" convention.
          const wentUp = row.deltaMinor > 0;
          const wentDown = row.deltaMinor < 0;
          // When last month was 0 and this month is positive, show "+New"
          // instead of a misleading "+Infinity%" string. Same for the
          // reverse: "−100%" reads as "stopped spending" which is what
          // we want.
          const isNew = row.lastMonth === 0 && row.thisMonth > 0;
          const isGone = row.lastMonth > 0 && row.thisMonth === 0;
          const deltaText = isNew
            ? "New"
            : isGone
              ? "−100%"
              : `${wentUp ? "+" : ""}${row.deltaPct.toFixed(0)}%`;
          return (
            <li key={row.categoryId}>
              <button
                type="button"
                onClick={onSelect ? () => onSelect(row) : undefined}
                disabled={!onSelect}
                aria-label={`Open ${row.name} spending history`}
                className={clsx(
                  "group/cat grid w-full grid-cols-[1fr_auto_auto] items-center gap-3 px-3 py-2 text-left text-sm transition-colors",
                  "outline-none focus:outline-none focus-visible:outline-none",
                  "hover:bg-primary-50/40 focus-visible:bg-primary-50/40 focus-visible:ring-2 focus-visible:ring-primary-300 focus-visible:ring-inset dark:hover:bg-primary-tint dark:focus-visible:bg-primary-tint dark:focus-visible:ring-primary-500",
                  onSelect && "cursor-pointer"
                )}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-3 w-3 shrink-0 rounded-sm"
                    style={{ background: row.color }}
                    aria-hidden
                  />
                  <span className="truncate font-medium text-ink">
                    {row.name}
                  </span>
                  {onSelect && (
                    <ArrowRight className="h-3 w-3 shrink-0 text-ink-soft opacity-0 transition-opacity group-hover/cat:opacity-100" />
                  )}
                </div>
                <span className="hidden text-right text-xs text-ink-soft tabular-nums sm:inline">
                  {row.lastMonth > 0
                    ? formatMoney(row.lastMonth, currency, { compact: true })
                    : "—"}
                </span>
                <span className="text-right font-semibold tabular-nums text-ink">
                  {row.thisMonth > 0
                    ? formatMoney(row.thisMonth, currency, { compact: true })
                    : "—"}
                </span>
                <span
                  className={clsx(
                    "inline-flex items-center justify-end gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums",
                    wentDown && "bg-primary-50 text-primary-700 dark:bg-primary-tint dark:text-primary-300",
                    wentUp && "bg-red-50 text-danger dark:bg-danger-tint",
                    !wentUp && !wentDown && "bg-primary-50/40 text-ink-soft dark:bg-primary-tint"
                  )}
                >
                  {wentDown ? (
                    <ArrowDown className="h-3 w-3" strokeWidth={2.5} />
                  ) : wentUp ? (
                    <ArrowUp className="h-3 w-3" strokeWidth={2.5} />
                  ) : (
                    <Minus className="h-3 w-3" strokeWidth={2.5} />
                  )}
                  {deltaText}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

