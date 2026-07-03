import type { CurrencyCode } from "@/types";

// Minor-unit factor for each supported currency. Extend as needed.
const FACTOR: Record<CurrencyCode, number> = {
  INR: 100,
  USD: 100,
  EUR: 100,
  GBP: 100,
};

const SYMBOL: Record<CurrencyCode, string> = {
  INR: "₹",
  USD: "$",
  EUR: "€",
  GBP: "£",
};

export function minorToMajor(minor: number, currency: CurrencyCode = "INR"): number {
  return minor / FACTOR[currency];
}

export function majorToMinor(major: number, currency: CurrencyCode = "INR"): number {
  return Math.round(major * FACTOR[currency]);
}

export function formatMoney(
  minor: number,
  currency: CurrencyCode = "INR",
  opts: { compact?: boolean; showSign?: boolean } = {}
): string {
  const major = minorToMajor(minor, currency);
  const sign = opts.showSign && major > 0 ? "+" : "";
  if (opts.compact && Math.abs(major) >= 1000) {
    const units = [
      { v: 1e7, s: "Cr" },   // 1,00,00,000  (Indian)
      { v: 1e5, s: "L" },    // 1,00,000
      { v: 1e3, s: "K" },
    ];
    for (const u of units) {
      if (Math.abs(major) >= u.v) {
        return `${sign}${SYMBOL[currency]}${(major / u.v).toFixed(1)}${u.s}`;
      }
    }
  }
  const formatter = new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  });
  return `${sign}${formatter.format(major)}`;
}

export function formatAmount(major: number, currency: CurrencyCode = "INR"): string {
  const formatter = new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  });
  return formatter.format(major);
}
