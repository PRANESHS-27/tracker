import {
  addDays,
  addMonths,
  differenceInDays,
  endOfMonth,
  format,
  parseISO,
  startOfMonth,
  subMonths,
} from "date-fns";
import type { Category, Transaction } from "@/types";
import { CATEGORY_BY_ID, categoryName, categoryColor } from "./categories";

// ---------------------------------------------------------------------------
// Performance
// ---------------------------------------------------------------------------
// Every analytics function in this file is called from React render paths
// and walks the full transactions list. The two biggest wins we can get
// without changing the data model are:
//
//   1. Don't re-compute month boundaries inside the loop. `inMonth` used to
//      call `startOfMonth(ref)` + `endOfMonth(ref)` on every call, so a loop
//      of 1000 transactions paid that cost 1000 times. Now every caller
//      computes the bounds once (via `monthBounds`) and the inner check is
//      a single integer comparison against the pre-parsed `dateMs` field
//      on the lifted `TxRow`.
//
//   2. Don't re-resolve `categoryId` → `Category` for every row. We use
//      `CATEGORY_BY_ID` (Map lookup, O(1)) instead of `find` (O(n)) inside
//      every aggregator.
//
// Both changes compound: the dashboard runs ~5 analytics calls per render
// and the insights page runs ~9, so a hot loop in any one of them was
// dragging the entire page.
//
// IMPORTANT: analytics functions take a `TxRow[]` (lifted form), not
// `Transaction[]`. Pages call `liftTransactions(tx.data)` once in a
// `useMemo` and feed the result in. The lift is O(m) and the resulting
// array is stable for the lifetime of the underlying `tx.data` reference,
// so memoization on the consumer side is correct.

/** A transaction with `dateMs` pre-parsed for fast comparisons. */
export type TxRow = Transaction & { dateMs: number };

/** Lift a list of transactions into `TxRow[]`. O(m). */
export function liftTransactions(txs: Transaction[]): TxRow[] {
  const out: TxRow[] = new Array(txs.length);
  for (let i = 0; i < txs.length; i++) {
    out[i] = { ...txs[i], dateMs: parseISO(txs[i].date).getTime() };
  }
  return out;
}

export type Totals = { income: number; expense: number; net: number };

export function totalsFor(transactions: TxRow[]): Totals {
  let income = 0, expense = 0;
  for (const t of transactions) {
    if (t.type === "income") income += t.amount;
    else expense += t.amount;
  }
  return { income, expense, net: income - expense };
}

// Pre-parse a tx's date string into epoch-ms so per-row code can do a
// single integer comparison against a month boundary instead of paying
// for `parseISO` + `isBefore` + `isAfter` on every call. The `lift`
// helper above does this once per tx; the inner loops just read the
// pre-computed number.

// Convenience: build the (startMs, endMs) pair for a ref date once, then
// use them across an entire analytics function. Callers MUST hoist this
// out of any per-tx loop.
export function monthBounds(ref: Date): { startMs: number; endMs: number } {
  return { startMs: startOfMonth(ref).getTime(), endMs: endOfMonth(ref).getTime() };
}

export function inMonth(t: TxRow, start: Date, end: Date): boolean {
  const ms = t.dateMs;
  return ms >= start.getTime() && ms <= end.getTime();
}

// `yyyy-MM` bucket key for a tx. Cheap string build, no Date object
// allocation — used to drive the bucketing passes in `monthlyTrend`,
// `categoryMonthHistory`, and `anomalies`.
function monthKeyOf(dateMs: number): string {
  // Faster than `format(new Date(dateMs), "yyyy-MM")` because we hand-build
  // the string from the UTC components. Inputs are all `yyyy-MM-dd` (so
  // UTC midnight), so UTC vs local doesn't matter for the bucket label.
  const d = new Date(dateMs);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + 1;
  return m < 10 ? `${y}-0${m}` : `${y}-${m}`;
}

export function pctChange(curr: number, prev: number): number {
  if (prev === 0) return curr === 0 ? 0 : 100;
  return ((curr - prev) / prev) * 100;
}

export function topCategories(
  transactions: TxRow[],
  ref: Date,
  n = 3
): { category: Category | undefined; amount: number }[] {
  const { startMs, endMs } = monthBounds(ref);
  const map = new Map<string, number>();
  for (const t of transactions) {
    if (t.type !== "expense") continue;
    if (t.dateMs < startMs || t.dateMs > endMs) continue;
    map.set(t.categoryId, (map.get(t.categoryId) ?? 0) + t.amount);
  }
  return Array.from(map.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([id, amount]) => ({
      category: CATEGORY_BY_ID.get(id),
      amount,
    }));
}

export function spendingByCategory(
  transactions: TxRow[],
  ref: Date
): { categoryId: string; name: string; color: string; amount: number }[] {
  const { startMs, endMs } = monthBounds(ref);
  const map = new Map<string, number>();
  for (const t of transactions) {
    if (t.type !== "expense") continue;
    if (t.dateMs < startMs || t.dateMs > endMs) continue;
    map.set(t.categoryId, (map.get(t.categoryId) ?? 0) + t.amount);
  }
  const out: { categoryId: string; name: string; color: string; amount: number }[] = [];
  map.forEach((amount, id) => {
    out.push({
      categoryId: id,
      name: categoryName(id),
      color: categoryColor(id),
      amount,
    });
  });
  return out.sort((a, b) => b.amount - a.amount);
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
  transactions: TxRow[],
  ref: Date = new Date()
): CategoryMonthComparison[] {
  const thisBounds = monthBounds(ref);
  const lastBounds = monthBounds(subMonths(ref, 1));
  const thisMap = new Map<string, number>();
  const lastMap = new Map<string, number>();
  for (const t of transactions) {
    if (t.type !== "expense") continue;
    if (t.dateMs >= thisBounds.startMs && t.dateMs <= thisBounds.endMs) {
      thisMap.set(t.categoryId, (thisMap.get(t.categoryId) ?? 0) + t.amount);
    } else if (
      t.dateMs >= lastBounds.startMs &&
      t.dateMs <= lastBounds.endMs
    ) {
      lastMap.set(t.categoryId, (lastMap.get(t.categoryId) ?? 0) + t.amount);
    }
  }
  // Union of all categories seen in either month.
  const ids = new Set<string>([...thisMap.keys(), ...lastMap.keys()]);
  const rows: CategoryMonthComparison[] = [];
  for (const id of ids) {
    const thisMonth = thisMap.get(id) ?? 0;
    const lastMonth = lastMap.get(id) ?? 0;
    rows.push({
      categoryId: id,
      name: categoryName(id),
      color: categoryColor(id),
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
  transactions: TxRow[],
  categoryId: string,
  months: number,
  ref: Date = new Date()
): { month: string; amount: number; date: Date }[] {
  // One pass: bucketize the selected category's expenses by `yyyy-MM`.
  // O(m) instead of O(months × m) like the previous implementation.
  const buckets = new Map<string, number>();
  for (const t of transactions) {
    if (t.type !== "expense") continue;
    if (t.categoryId !== categoryId) continue;
    const key = monthKeyOf(t.dateMs);
    buckets.set(key, (buckets.get(key) ?? 0) + t.amount);
  }
  const out: { month: string; amount: number; date: Date }[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = subMonths(ref, i);
    const key = monthKeyOf(d.getTime());
    out.push({ month: format(d, "MMM"), amount: buckets.get(key) ?? 0, date: d });
  }
  return out;
}

export function monthlyTrend(
  transactions: TxRow[],
  months = 6,
  ref: Date = new Date()
): { month: string; income: number; expense: number; net: number }[] {
  // One pass: bucketize tx by `yyyy-MM` (all types), accumulate income
  // vs expense. O(m) instead of O(months × m).
  type Acc = { income: number; expense: number };
  const buckets = new Map<string, Acc>();
  for (const t of transactions) {
    const key = monthKeyOf(t.dateMs);
    const cur = buckets.get(key) ?? { income: 0, expense: 0 };
    if (t.type === "income") cur.income += t.amount;
    else cur.expense += t.amount;
    buckets.set(key, cur);
  }
  const out: { month: string; income: number; expense: number; net: number }[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = subMonths(ref, i);
    const key = monthKeyOf(d.getTime());
    const a = buckets.get(key) ?? { income: 0, expense: 0 };
    out.push({
      month: format(d, "MMM"),
      income: a.income,
      expense: a.expense,
      net: a.income - a.expense,
    });
  }
  return out;
}

export function dailySpendThisMonth(transactions: TxRow[]): number[] {
  const ref = new Date();
  const start = startOfMonth(ref);
  const end = endOfMonth(ref);
  const startMs = start.getTime();
  const endMs = end.getTime();
  const days = differenceInDays(end, start) + 1;
  const arr = new Array(days).fill(0) as number[];
  for (const t of transactions) {
    if (t.type !== "expense") continue;
    if (t.dateMs < startMs || t.dateMs > endMs) continue;
    // t.dateMs is UTC midnight of the tx day. The day index in `arr` is
    // 0-based relative to the local start of month. We use the UTC date
    // components to keep it deterministic across the user's timezone
    // (tx.date is always date-only, so this is stable).
    const d = new Date(t.dateMs);
    const day = d.getUTCDate() - 1;
    arr[day] += t.amount;
  }
  return arr;
}

export function averageDailySpendThisMonth(transactions: TxRow[]): number {
  const days = dailySpendThisMonth(transactions);
  const today = new Date().getDate();
  const used = days.slice(0, today);
  const total = used.reduce((s, v) => s + v, 0);
  return today === 0 ? 0 : total / today;
}

export function projectedMonthEnd(transactions: TxRow[]): number {
  const days = dailySpendThisMonth(transactions);
  const total = days.reduce((s, v) => s + v, 0);
  const today = new Date().getDate();
  if (today === 0) return 0;
  return (total / today) * days.length;
}

export function anomalies(transactions: TxRow[]): Transaction[] {
  // One pass: track per-category running sum + count for the last 90
  // days, and a list of "suspect" transactions (those whose amount is
  // >2x the running average at that point). After the pass, a single
  // filter keeps only suspects whose average is > 0 (i.e. there were
  // enough samples in the window to call it an anomaly). Replaces
  // three full passes (date filter + accum + final filter) with one.
  const cutoff = subMonths(new Date(), 3).getTime();
  type CatState = { sum: number; count: number; suspects: Transaction[] };
  const byCat = new Map<string, CatState>();
  for (const t of transactions) {
    if (t.type !== "expense") continue;
    if (t.dateMs < cutoff) continue;
    let state = byCat.get(t.categoryId);
    if (!state) {
      state = { sum: 0, count: 0, suspects: [] };
      byCat.set(t.categoryId, state);
    }
    const avg = state.count === 0 ? 0 : state.sum / state.count;
    if (avg > 0 && t.amount > avg * 2) {
      state.suspects.push(t);
    }
    state.sum += t.amount;
    state.count += 1;
  }
  const out: Transaction[] = [];
  byCat.forEach((state) => {
    if (state.suspects.length > 0) out.push(...state.suspects);
  });
  return out;
}

export function recurringCandidates(transactions: TxRow[]): {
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
    groups.get(key)!.months.add(monthKeyOf(t.dateMs));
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
