"use client";
import clsx from "clsx";
import type { CurrencyCode } from "@/types";
import { Select } from "@/components/ui/Primitives";
import { ProfileDropdown } from "@/components/auth/ProfileDropdown";
import { ThemeToggle } from "./ThemeToggle";

/* ---------------------------------------------------------------------------
 * Topbar
 * ---------------------------------------------------------------------------
 * Sticky top bar shown on every page inside the Shell. The global search
 * input that used to live here was removed when the Transactions page got
 * its own filter row (the prop was never wired up by the parent Shell, so
 * typing did nothing). The `onSearch` prop is therefore gone too.
 *
 * Right-hand cluster, in order:
 *   1. Currency selector — sets the user's display currency
 *   2. Theme toggle     — light / dark / system
 *   3. Profile dropdown — opens the menu (theme sub-picker, sign out, etc.)
 *
 * The sticky bg uses `bg-bg/70` (the resolved surface color at 70% alpha)
 * so it picks up the active theme. The elevation prop bumps the alpha to
 * 90% and adds a stronger shadow once the user scrolls.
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
        "sticky top-0 z-30 flex h-16 items-center gap-3 border-b px-4 transition-all duration-300 ease-smooth md:px-6",
        elevated
          ? "border-primary-200/60 bg-bg/90 shadow-card-hover backdrop-blur"
          : "border-border/60 bg-bg/70 backdrop-blur"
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
