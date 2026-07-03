"use client";
import clsx from "clsx";
import type { CurrencyCode } from "@/types";
import { Select } from "@/components/ui/Primitives";
import { ProfileDropdown } from "@/components/auth/ProfileDropdown";
import { ThemeToggle } from "./ThemeToggle";

/* ---------------------------------------------------------------------------
 * Topbar
 * ---------------------------------------------------------------------------
 * Sticky top bar shown on every page inside the Shell. The right-hand
 * cluster is, in order:
 *   1. Currency selector — sets the user's display currency
 *   2. Theme toggle     — light / dark / system
 *   3. Profile dropdown — opens the menu (theme sub-picker, sign out)
 *
 * Border treatment: a thin gradient line via `from-transparent via-
 * border to-transparent` so the divider feels designed rather than
 * mechanical. When the user scrolls past 8px, the surface gets the
 * new layered card-hover shadow.
 * ---------------------------------------------------------------------------
 */

export function Topbar({
  currency,
  onCurrencyChange,
  elevated = false,
}: {
  currency: CurrencyCode;
  onCurrencyChange: (c: CurrencyCode) => void;
  /** Pass true once the page has been scrolled — strengthens the shadow. */
  elevated?: boolean;
}) {
  return (
    <header
      className={clsx(
        "sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border px-4 transition-all duration-300 ease-smooth md:px-6",
        elevated
          ? "bg-bg/90 shadow-card-hover backdrop-blur"
          : "bg-bg/70 backdrop-blur"
      )}
    >
      <div className="ml-auto flex items-center gap-2">
        <Select
          value={currency}
          onChange={(e) => onCurrencyChange(e.target.value as CurrencyCode)}
          className="w-28"
          aria-label="Currency"
        >
          <option value="INR">₹ INR</option>
          <option value="USD">$ USD</option>
          <option value="EUR">€ EUR</option>
          <option value="GBP">£ GBP</option>
        </Select>
        <ThemeToggle />
        <ProfileDropdown />
      </div>
    </header>
  );
}
