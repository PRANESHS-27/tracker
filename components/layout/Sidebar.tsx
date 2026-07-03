"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import {
  LayoutDashboard,
  ArrowLeftRight,
  PieChart,
  Landmark,
  TrendingUp,
  Sparkles,
  Wallet,
  CircleUser,
} from "lucide-react";

const NAV = [
  { href: "/",             label: "Dashboard",    icon: LayoutDashboard },
  { href: "/transactions", label: "Transactions", icon: ArrowLeftRight },
  { href: "/budgets",      label: "Budgets",      icon: PieChart },
  { href: "/loans",        label: "Loans",        icon: Landmark },
  { href: "/investments",  label: "Investments",  icon: TrendingUp },
  { href: "/insights",     label: "Insights",     icon: Sparkles },
  { href: "/profile",      label: "Profile",      icon: CircleUser },
];

export function Sidebar() {
  const pathname = usePathname();
  return (
    // `bg-bg-soft` and `border-border` resolve to the dark-mode CSS vars
    // (see globals.css), so the sidebar surface follows the theme.
    <aside className="hidden w-64 shrink-0 border-r border-border bg-bg-soft md:block animate-fade-in">
      <div className="flex h-16 items-center gap-2 border-b border-border px-5">
        <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-b from-primary-500 to-primary-600 text-white shadow-soft transition-transform duration-300 ease-spring hover:rotate-6 hover:scale-105">
          <Wallet className="h-5 w-5" />
        </div>
        <div className="leading-tight">
          <p className="text-sm font-semibold text-ink">Mintly</p>
          <p className="text-[11px] text-ink-soft">Personal finance</p>
        </div>
      </div>
      <nav className="p-3">
        <ul className="space-y-1">
          {NAV.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className={clsx(
                    "group relative flex items-center gap-3 overflow-hidden rounded-xl px-3 py-2 text-sm font-medium transition-all duration-200 ease-smooth hover:translate-x-0.5",
                    active
                      ? "bg-gradient-to-r from-primary-500 to-primary-600 text-white shadow-soft"
                      : "text-ink-soft hover:bg-primary-tint hover:text-ink"
                  )}
                >
                  {active && (
                    <span className="absolute left-0 top-0 h-full w-1 bg-primary-700" />
                  )}
                  <Icon
                    className={clsx(
                      "h-4 w-4 transition-transform duration-300 ease-spring group-hover:scale-110",
                      active ? "text-white" : "text-primary-500 group-hover:text-primary-600"
                    )}
                  />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      {/* Tip card uses `bg-bg` (the resolved surface) and `border-border`
       * so it sits on the sidebar with a subtle elevation. */}
      <div className="m-3 mt-6 rounded-2xl border border-border bg-bg p-4 shadow-soft animate-pulse-soft">
        <p className="text-xs font-semibold text-ink">Tip</p>
        <p className="mt-1 text-xs text-ink-soft">
          Add expenses as you make them — your charts, budgets, and AI insights
          update instantly.
        </p>
      </div>
    </aside>
  );
}

export function MobileNav() {
  const pathname = usePathname();
  return (
    // `bg-bg/95` resolves to the surface color at 95% alpha, so the bottom
    // bar follows the theme. `border-border` swaps with the theme too.
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-bg/95 shadow-card-hover backdrop-blur md:hidden">
      <ul className="grid grid-cols-7">
        {NAV.map((item) => {
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                className={clsx(
                  "relative flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium transition-all duration-200 ease-smooth",
                  active ? "text-primary-600 dark:text-primary-300" : "text-ink-soft hover:text-ink"
                )}
              >
                <span
                  className={clsx(
                    "grid place-items-center transition-transform duration-300 ease-spring",
                    active && "scale-110"
                  )}
                >
                  <Icon className="h-5 w-5" />
                </span>
                {item.label}
                {active && (
                  <span className="absolute -top-px left-1/2 h-0.5 w-8 -translate-x-1/2 rounded-full bg-primary-500" />
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
