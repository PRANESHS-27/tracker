import {
  addDays,
  addMonths,
  differenceInDays,
  endOfMonth,
  format,
  isAfter,
  isBefore,
  parseISO,
  startOfMonth,
  subMonths,
} from "date-fns";
import type { Category, Transaction } from "@/types";
import { DEFAULT_CATEGORIES } from "./categories";

export type Totals = { income: number; expense: number; net: number };

export function totalsFor(transactions: Transaction[]): Totals {
  let income = 0, expense = 0;
  for (const t of transactions) {
    if (t.type === "income") income += t.amount;
    else expense += t.amount;
  }
  return { income, expense, net: income - expense };
}

export function inMonth(t: Transaction, ref: Date): boolean {
  const d = parseISO(t.date);
  return !isBefore(d, startOfMonth(ref)) && !isAfter(d, endOfMonth(ref));
}

export function pctChange(curr: number, prev: number): number {
  if (prev === 0) return curr === 0 ? 0 : 100;
  return ((curr - prev) / prev) * 100;
}

export function topCategories(
  transactions: Transaction[],
  ref: Date,
  n = 3
): { category: Category | undefined; amount: number }[] {
  const map = new Map<string, number>();
  for (const t of transactions) {
    if (t.type !== "expense") continue;
    if (!inMonth(t, ref)) continue;
    map.set(t.categoryId, (map.get(t.categoryId) ?? 0) + t.amount);
  }
  return Array.from(map.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([id, amount]) => ({
      category: DEFAULT_CATEGORIES.find((c) => c.id === id),
      amount,
    }));
}

export function spendingByCategory(
  transactions: Transaction[],
  ref: Date
): { categoryId: string; name: string; color: string; amount: number }[] {
  const map = new Map<string, number>();
  for (const t of transactions) {
    if (t.type !== "expense") continue;
    if (!inMonth(t, ref)) continue;
    map.set(t.categoryId, (map.get(t.categoryId) ?? 0) + t.amount);
  }
  return Array.from(map.entries())
    .map(([id, amount]) => {
      const c = DEFAULT_CATEGORIES.find((c) => c.id === id);
      return {
        categoryId: id,
        name: c?.name ?? id,
        color: c?.color ?? "#999",
        amount,
      };
    })
    .sort((a, b) => b.amount - a.amount);
}

// ---------------------------------------------------------------------------
// Month-over-month by category
// ---------------------------------------------------------------------------
// For each category the user spent in EITHER this month or last month,
// returns the two totals and the percentage change. Sorts by the larger
// of the two amounts so the categories the user actually uses float to
// the top — a category with ₹0 this month but ₹2,000 last month still
// shows up (with `thisMonth: 0`).
//
// A few subtleties worth knowing:
//   - The "delta" is signed: positive means the user spent MORE this
//     month (bad for a budget), negative means less. The UI flips the
//     sign convention (green when spent less) so the colors are
//     intuitive.
//   - `pctChange` returns 100 when `prev === 0 && curr > 0` and 0 when
//     both are 0 — so the rows don't divide by zero or show "Infinity".
//   - "Other" rows (transactions whose categoryId is no longer in
//     DEFAULT_CATEGORIES) still appear — the label falls back to the id.
//     This matters for users who had categories in old builds.
export type CategoryMonthComparison = {
  categoryId: string;
  name: string;
  color: string;
  thisMonth: number;
  lastMonth: number;
  deltaPct: number;
  // The signed MINOR-unit difference (thisMonth - lastMonth), so the
  // UI can show "₹+500" or "₹-200" without re-deriving it.
  deltaMinor: number;
};

export function categoryMonthComparison(
  transactions: Transaction[],
  ref: Date = new Date()
): CategoryMonthComparison[] {
  const last = subMonths(ref, 1);
  const thisMap = new Map<string, number>();
  const lastMap = new Map<string, number>();
  for (const t of transactions) {
    if (t.type !== "expense") continue;
    if (inMonth(t, ref)) {
      thisMap.set(t.categoryId, (thisMap.get(t.categoryId) ?? 0) + t.amount);
    } else if (inMonth(t, last)) {
      lastMap.set(t.categoryId, (lastMap.get(t.categoryId) ?? 0) + t.amount);
    }
  }
  // Union of all categories seen in either month.
  const ids = new Set<string>([...thisMap.keys(), ...lastMap.keys()]);
  const rows: CategoryMonthComparison[] = [];
  for (const id of ids) {
    const c = DEFAULT_CATEGORIES.find((x) => x.id === id);
    const thisMonth = thisMap.get(id) ?? 0;
    const lastMonth = lastMap.get(id) ?? 0;
    rows.push({
      categoryId: id,
      name: c?.name ?? id,
      color: c?.color ?? "#999",
      thisMonth,
      lastMonth,
      deltaPct: pctChange(thisMonth, lastMonth),
      deltaMinor: thisMonth - lastMonth,
    });
  }
  // Sort: largest absolute spend (current or last) at the top, so the
  // card always leads with the categories the user actually uses. We
  // use the max of the two so a category that dropped to 0 this month
  // doesn't sink to the bottom.
  return rows.sort((a, b) => Math.max(b.thisMonth, b.lastMonth) - Math.max(a.thisMonth, a.lastMonth));
}

// ---------------------------------------------------------------------------
// categoryMonthHistory
// ---------------------------------------------------------------------------
// Returns the per-month spend for a single category going back `months`
// from `ref`. Used by the "click a category" detail modal so the user
// can see whether a spike is a one-off or a trend.
//
// A few subtleties:
//   - We always return exactly `months` rows (one per calendar month),
//     even when the user has no transactions in some of them. A
//     continuous time axis matters more for a chart than a dense list.
//   - The label is "MMM" (e.g. "Jul") for the X axis — matches the
//     MonthlyTrend chart so the two are visually consistent.
//   - We pass the category through `categoryMonthComparison`-style
//     filtering: only `type === "expense"` counts. EMI transactions
//     (loanId set) are included, so a loan that started this month
//     shows up in its category's history.
export function categoryMonthHistory(
  transactions: Transaction[],
  categoryId: string,
  months: number,
  ref: Date = new Date()
): { month: string; amount: number; date: Date }[] {
  const out: { month: string; amount: number; date: Date }[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = subMonths(ref, i);
    let amount = 0;
    for (const t of transactions) {
      if (t.type !== "expense") continue;
      if (t.categoryId !== categoryId) continue;
      if (!inMonth(t, d)) continue;
      amount += t.amount;
    }
    out.push({ month: format(d, "MMM"), amount, date: d });
  }
  return out;
}

export function monthlyTrend(
  transactions: Transaction[],
  months = 6,
  ref: Date = new Date()
): { month: string; income: number; expense: number; net: number }[] {
  const out: { month: string; income: number; expense: number; net: number }[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = subMonths(ref, i);
    let income = 0, expense = 0;
    for (const t of transactions) {
      if (!inMonth(t, d)) continue;
      if (t.type === "income") income += t.amount;
      else expense += t.amount;
    }
    out.push({
      month: format(d, "MMM"),
      income,
      expense,
      net: income - expense,
    });
  }
  return out;
}

export function dailySpendThisMonth(transactions: Transaction[]): number[] {
  const ref = new Date();
  const start = startOfMonth(ref);
  const end = endOfMonth(ref);
  const days = differenceInDays(end, start) + 1;
  const arr = new Array(days).fill(0) as number[];
  for (const t of transactions) {
    if (t.type !== "expense") continue;
    if (!inMonth(t, ref)) continue;
    const day = parseISO(t.date).getDate() - 1;
    arr[day] += t.amount;
  }
  return arr;
}

export function averageDailySpendThisMonth(transactions: Transaction[]): number {
  const days = dailySpendThisMonth(transactions);
  const today = new Date().getDate();
  const used = days.slice(0, today);
  const total = used.reduce((s, v) => s + v, 0);
  return today === 0 ? 0 : total / today;
}

export function projectedMonthEnd(transactions: Transaction[]): number {
  const days = dailySpendThisMonth(transactions);
  const total = days.reduce((s, v) => s + v, 0);
  const today = new Date().getDate();
  if (today === 0) return 0;
  return (total / today) * days.length;
}

export function anomalies(transactions: Transaction[]): Transaction[] {
  // Flag expenses > 2x the 90-day average of their category.
  const cutoff = subMonths(new Date(), 3);
  const byCat = new Map<string, number[]>();
  for (const t of transactions) {
    if (t.type !== "expense") continue;
    if (isBefore(parseISO(t.date), cutoff)) continue;
    if (!byCat.has(t.categoryId)) byCat.set(t.categoryId, []);
    byCat.get(t.categoryId)!.push(t.amount);
  }
  const avg = new Map<string, number>();
  byCat.forEach((arr, k) => {
    avg.set(k, arr.reduce((s, v) => s + v, 0) / arr.length);
  });
  return transactions.filter((t) => {
    if (t.type !== "expense") return false;
    const a = avg.get(t.categoryId) ?? 0;
    return a > 0 && t.amount > a * 2;
  });
}

export function recurringCandidates(transactions: Transaction[]): {
  categoryId: string;
  amount: number;
  hits: number;
}[] {
  // Same amount + same note appearing in >= 2 different months.
  const groups = new Map<string, { amount: number; months: Set<string> }>();
  for (const t of transactions) {
    if (t.type !== "expense") continue;
    const key = `${t.categoryId}|${t.amount}|${(t.note ?? "").trim().toLowerCase()}`;
    if (!groups.has(key)) groups.set(key, { amount: t.amount, months: new Set() });
    groups.get(key)!.months.add(format(parseISO(t.date), "yyyy-MM"));
  }
  const out: { categoryId: string; amount: number; hits: number }[] = [];
  groups.forEach((v, k) => {
    if (v.months.size >= 2) {
      out.push({ categoryId: k.split("|")[0], amount: v.amount, hits: v.months.size });
    }
  });
  return out.sort((a, b) => b.hits - a.hits);
}

export function monthLabel(d: Date = new Date()): string {
  return format(d, "MMMM yyyy");
}

export { addMonths, addDays };
