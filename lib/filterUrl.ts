import { startOfMonth, format } from "date-fns";

/* ---------------------------------------------------------------------------
 * URL-persisted filter state for /transactions
 * ---------------------------------------------------------------------------
 * All filter inputs on the Transactions page are stored in the URL so
 * the user can:
 *   - share a filtered view (paste the URL in chat)
 *   - bookmark a view
 *   - press Back/Forward to undo/redo filter changes
 *   - hard-refresh without losing their work
 *
 * Centralizing the URL format in one place means we can rename a param
 * or change the default in a single edit, and the parser/serializer
 * stay in lockstep (one bug fix covers both directions).
 *
 * The defaults are *not* the empty filter — they're "current month to
 * date, newest first". That matches the analytics pages' convention and
 * means a fresh page visit always shows the most useful slice. The
 * user can clear the date range with the "Clear filters" pill.
 *
 * Money: amountMin / amountMax are MAJOR UNITS (e.g. "12.50") so the
 * input field renders a familiar number to the user. The Transactions
 * page converts to minor units when comparing.
 * ---------------------------------------------------------------------------
 */

export type SortKey =
  | "date-desc"
  | "date-asc"
  | "amount-desc"
  | "amount-asc"
  | "category-asc";

export const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "date-desc", label: "Newest first" },
  { value: "date-asc", label: "Oldest first" },
  { value: "amount-desc", label: "Amount: high to low" },
  { value: "amount-asc", label: "Amount: low to high" },
  { value: "category-asc", label: "Category A → Z" },
];

export type Filters = {
  q: string;
  type: "all" | "expense" | "income";
  category: string;
  dateFrom: string | null; // ISO yyyy-MM-dd
  dateTo: string | null;
  amountMin: string; // major units, as typed
  amountMax: string;
  sort: SortKey;
};

export const DEFAULT_FILTERS: Filters = {
  q: "",
  type: "all",
  category: "all",
  dateFrom: format(startOfMonth(new Date()), "yyyy-MM-dd"),
  dateTo: format(new Date(), "yyyy-MM-dd"),
  amountMin: "",
  amountMax: "",
  sort: "date-desc",
};

export function parseFilters(params: URLSearchParams): Filters {
  const f: Filters = { ...DEFAULT_FILTERS };
  if (params.has("q")) f.q = params.get("q") ?? "";
  const t = params.get("type");
  if (t === "all" || t === "expense" || t === "income") f.type = t;
  if (params.has("category")) f.category = params.get("category") ?? "all";
  if (params.has("from")) f.dateFrom = params.get("from");
  if (params.has("to")) f.dateTo = params.get("to");
  if (params.has("min")) f.amountMin = params.get("min") ?? "";
  if (params.has("max")) f.amountMax = params.get("max") ?? "";
  const s = params.get("sort");
  if (s && SORT_OPTIONS.some((o) => o.value === s)) f.sort = s as SortKey;
  return f;
}

export function serializeFilters(f: Filters): URLSearchParams {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.type !== "all") p.set("type", f.type);
  if (f.category !== "all") p.set("category", f.category);
  if (f.dateFrom && f.dateFrom !== DEFAULT_FILTERS.dateFrom) p.set("from", f.dateFrom);
  if (f.dateTo && f.dateTo !== DEFAULT_FILTERS.dateTo) p.set("to", f.dateTo);
  if (f.amountMin) p.set("min", f.amountMin);
  if (f.amountMax) p.set("max", f.amountMax);
  if (f.sort !== "date-desc") p.set("sort", f.sort);
  return p;
}

/* Count of "active" filters — anything that diverges from the default.
 * Used by the page header to render "3 filters active" and decide
 * whether to show the "Clear filters" button. */
export function activeFilterCount(f: Filters): number {
  let n = 0;
  if (f.q) n++;
  if (f.type !== "all") n++;
  if (f.category !== "all") n++;
  if (f.dateFrom && f.dateFrom !== DEFAULT_FILTERS.dateFrom) n++;
  if (f.dateTo && f.dateTo !== DEFAULT_FILTERS.dateTo) n++;
  if (f.amountMin) n++;
  if (f.amountMax) n++;
  if (f.sort !== "date-desc") n++;
  return n;
}

/* Apply filters to a transactions list. Pure function so it can be
 * unit-tested independently of React. The category lookup uses the
 * DEFAULT_CATEGORIES list passed in by the caller (to keep this
 * module dependency-free). */
import type { CurrencyCode, Transaction } from "@/types";
import { parseISO, isAfter, isBefore } from "date-fns";

export function applyFilters(
  list: Transaction[],
  f: Filters,
  opts: { categoryNameById: (id: string) => string; currency?: CurrencyCode }
): Transaction[] {
  const out: Transaction[] = [];
  const q = f.q.trim().toLowerCase();
  // The form gives us major units (e.g. "12.50"); transactions store
  // minor units (e.g. 1250 for ₹12.50). Multiply by the currency
  // factor to keep the comparison apples-to-apples.
  const factor = currencyFactor(opts.currency);
  const minMinor = f.amountMin && Number.isFinite(Number(f.amountMin))
    ? Math.round(Number(f.amountMin) * factor)
    : null;
  const maxMinor = f.amountMax && Number.isFinite(Number(f.amountMax))
    ? Math.round(Number(f.amountMax) * factor)
    : null;
  const from = f.dateFrom ? parseISO(f.dateFrom) : null;
  const to = f.dateTo ? parseISO(f.dateTo) : null;

  for (const t of list) {
    if (f.type !== "all" && t.type !== f.type) continue;
    if (f.category !== "all" && t.categoryId !== f.category) continue;
    if (q) {
      const catName = opts.categoryNameById(t.categoryId).toLowerCase();
      const note = (t.note ?? "").toLowerCase();
      const dateStr = t.date.toLowerCase();
      if (!catName.includes(q) && !note.includes(q) && !dateStr.includes(q)) continue;
    }
    if (from) {
      const d = parseISO(t.date);
      if (isBefore(d, from)) continue;
    }
    if (to) {
      const d = parseISO(t.date);
      if (isAfter(d, to)) continue;
    }
    if (minMinor != null && t.amount < minMinor) continue;
    if (maxMinor != null && t.amount > maxMinor) continue;
    out.push(t);
  }

  // Sort. We do this here (rather than in a separate useMemo) so the
  // shape of `applyFilters` is "filter then sort" and the test surface
  // is one function.
  const cmp = sortComparator(f.sort, opts);
  out.sort(cmp);
  return out;
}

// Minor-unit factor per currency. Mirrors lib/money.ts so the
// filter math doesn't pull the money module (which is browser-only).
function currencyFactor(c: CurrencyCode | undefined): number {
  switch (c) {
    case "USD":
    case "EUR":
    case "GBP":
    case "INR":
    default:
      return 100;
  }
}

function sortComparator(
  sort: SortKey,
  opts: { categoryNameById: (id: string) => string }
): (a: Transaction, b: Transaction) => number {
  switch (sort) {
    case "date-asc":
      return (a, b) => a.date.localeCompare(b.date);
    case "amount-desc":
      return (a, b) => b.amount - a.amount;
    case "amount-asc":
      return (a, b) => a.amount - b.amount;
    case "category-asc":
      return (a, b) =>
        opts.categoryNameById(a.categoryId).localeCompare(
          opts.categoryNameById(b.categoryId)
        );
    case "date-desc":
    default:
      return (a, b) => b.date.localeCompare(a.date);
  }
}
