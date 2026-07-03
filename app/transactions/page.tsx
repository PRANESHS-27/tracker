"use client";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { format } from "date-fns";
import { Calendar, Download, Filter, Search, X } from "lucide-react";
import { Badge, Button, Card, Input, Select } from "@/components/ui/Primitives";
import { useTransactions } from "@/hooks/useData";
import { useCurrency } from "@/components/layout/CurrencyProvider";
import { formatMoney, minorToMajor } from "@/lib/money";
import { TransactionForm } from "@/components/transactions/TransactionForm";
import { TransactionTable } from "@/components/transactions/TransactionTable";
import { RecurringSection } from "@/components/transactions/RecurringSection";
import { DEFAULT_CATEGORIES, getCategory } from "@/lib/categories";
import { downloadCsv, serializeCsv } from "@/lib/csv";
import type { CurrencyCode, Transaction } from "@/types";
import {
  DEFAULT_FILTERS,
  SORT_OPTIONS,
  activeFilterCount,
  applyFilters,
  parseFilters,
  serializeFilters,
  type Filters,
} from "@/lib/filterUrl";
import { FilterPill } from "@/components/transactions/FilterPill";

/* ---------------------------------------------------------------------------
 * TransactionsPage
 * ---------------------------------------------------------------------------
 * Lists every transaction in the user's store with a rich filter row.
 * All filter state lives in the URL (see lib/filterUrl.ts) so the user
 * can share, refresh, and back-button their way through filtered views.
 *
 * The `setFilters` callback below is debounced for free-text inputs
 * (search, amount min/max) so the URL doesn't change on every
 * keystroke. Date / type / category / sort changes write immediately.
 *
 * The page also wires up the CSV export button (see Feature B) — the
 * "Download CSV" button serializes the currently filtered set.
 * ---------------------------------------------------------------------------
 */

export default function TransactionsPage() {
  const { currency } = useCurrency();
  const tx = useTransactions();
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();

  // Parse URL → filters on every render. Memoize on the search string
  // so we don't re-parse on every unrelated re-render (e.g. when a
  // transaction is added).
  const filters = useMemo<Filters>(
    () => parseFilters(new URLSearchParams(search.toString())),
    [search]
  );

  // Debounce timer for free-text fields. We coalesce the q / min / max
  // URL writes so a user typing "amazon" doesn't fire 6 history entries.
  const writeTimer = useRef<number | null>(null);
  const setFilters = useCallback(
    (patch: Partial<Filters>) => {
      const next: Filters = { ...filters, ...patch };
      const isText =
        "q" in patch || "amountMin" in patch || "amountMax" in patch;
      const apply = () => {
        const qs = serializeFilters(next).toString();
        router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
      };
      if (isText) {
        if (writeTimer.current) window.clearTimeout(writeTimer.current);
        writeTimer.current = window.setTimeout(apply, 250);
      } else {
        if (writeTimer.current) window.clearTimeout(writeTimer.current);
        apply();
      }
    },
    [filters, router, pathname]
  );

  // Clean up the debounce on unmount so a pending write doesn't fire
  // against an unmounted component.
  useEffect(() => {
    return () => {
      if (writeTimer.current) window.clearTimeout(writeTimer.current);
    };
  }, []);

  // Apply filters + sort. Pure function (lib/filterUrl.ts) so the
  // math is testable in isolation. We pass a category-name resolver
  // so the dependency on DEFAULT_CATEGORIES lives in one place.
  const filtered = useMemo(
    () =>
      applyFilters(tx.data, filters, {
        categoryNameById: (id) => getCategory(id)?.name ?? id,
        currency,
      }),
    [tx.data, filters, currency]
  );

  // Totals reflect the filtered set so the cards update with the view.
  const totals = useMemo(() => {
    let inc = 0, exp = 0;
    for (const t of filtered) {
      if (t.type === "income") inc += t.amount;
      else exp += t.amount;
    }
    return { inc, exp, net: inc - exp };
  }, [filtered]);

  const activeCount = activeFilterCount(filters);
  const clearAll = () => router.replace(pathname, { scroll: false });

  // A small helper for FilterPill labels. The category pill shows the
  // human-readable name, not the id; everything else uses its raw value.
  const catName = (id: string) => getCategory(id)?.name ?? id;

  // Stable callback so the memoized <TransactionTable> doesn't see a
  // new `onDelete` reference on every render and skip its cache.
  const onDeleteTx = useCallback((id: string) => tx.remove(id), [tx]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-ink">Transactions</h1>
        <p className="text-sm text-ink-soft">Search, filter, and review every entry.</p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <TransactionForm />
        </Card>
        <Card className="lg:col-span-2" title="Filters & totals" tone="elevated">
          {/* Row 1: free-text + type/category. On mobile these wrap. */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
              <Input
                placeholder="Search notes, categories…"
                value={filters.q}
                onChange={(e) => setFilters({ q: e.target.value })}
                className="pl-9"
              />
            </div>
            <Select
              value={filters.type}
              onChange={(e) =>
                setFilters({ type: e.target.value as Filters["type"] })
              }
            >
              <option value="all">All types</option>
              <option value="expense">Expenses</option>
              <option value="income">Income</option>
            </Select>
            <Select
              value={filters.category}
              onChange={(e) => setFilters({ category: e.target.value })}
            >
              <option value="all">All categories</option>
              {DEFAULT_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>

          {/* Row 2: date range + amount range. The labels are inline
           * with the inputs so the row stays compact on mobile. */}
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs text-ink-soft">From</label>
              <div className="relative">
                <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
                <Input
                  type="date"
                  value={filters.dateFrom ?? ""}
                  onChange={(e) =>
                    setFilters({ dateFrom: e.target.value || null })
                  }
                  className="pl-9"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs text-ink-soft">To</label>
              <div className="relative">
                <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
                <Input
                  type="date"
                  value={filters.dateTo ?? ""}
                  onChange={(e) =>
                    setFilters({ dateTo: e.target.value || null })
                  }
                  className="pl-9"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs text-ink-soft">
                Min amount
              </label>
              <Input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                placeholder="0"
                value={filters.amountMin}
                onChange={(e) => setFilters({ amountMin: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-ink-soft">
                Max amount
              </label>
              <Input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                placeholder="∞"
                value={filters.amountMax}
                onChange={(e) => setFilters({ amountMax: e.target.value })}
              />
            </div>
          </div>

          {/* Row 3: sort + totals. Sort sits on the left so the totals
           * read in the same line on wide screens. */}
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <div className="w-full sm:w-48">
              <label className="mb-1 block text-xs text-ink-soft">Sort by</label>
              <Select
                value={filters.sort}
                onChange={(e) =>
                  setFilters({ sort: e.target.value as Filters["sort"] })
                }
              >
                {SORT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="ml-auto grid flex-1 grid-cols-3 gap-2 text-sm sm:max-w-md">
              <div className="rounded-xl border border-border bg-primary-tint p-3 animate-enter" style={{ animationDelay: "0ms" }}>
                <p className="text-xs text-ink-soft">Income</p>
                <p className="font-display text-base font-semibold tabular-nums text-primary-700 dark:text-primary-300">
                  {formatMoney(totals.inc, currency, { compact: true })}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-danger-tint p-3 animate-enter" style={{ animationDelay: "60ms" }}>
                <p className="text-xs text-ink-soft">Spending</p>
                <p className="font-display text-base font-semibold tabular-nums text-danger">
                  {formatMoney(totals.exp, currency, { compact: true })}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-bg-soft p-3 animate-enter" style={{ animationDelay: "120ms" }}>
                <p className="text-xs text-ink-soft">Net</p>
                <p className="font-display text-base font-semibold tabular-nums text-ink">
                  {formatMoney(totals.net, currency, { compact: true })}
                </p>
              </div>
            </div>
          </div>

          {/* Row 4: active-filter pills. Each pill clears one filter;
           * "Clear all" resets to the URL defaults. We only show this
           * row if at least one filter is non-default — otherwise it's
           * visual noise. */}
          {activeCount > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
              <Filter className="h-3.5 w-3.5 text-ink-soft" />
              <span className="text-xs text-ink-soft">Active:</span>
              {filters.q && (
                <FilterPill
                  label={`"${filters.q}"`}
                  onClear={() => setFilters({ q: "" })}
                />
              )}
              {filters.type !== "all" && (
                <FilterPill
                  label={`Type: ${filters.type}`}
                  onClear={() => setFilters({ type: "all" })}
                />
              )}
              {filters.category !== "all" && (
                <FilterPill
                  label={`Category: ${catName(filters.category)}`}
                  onClear={() => setFilters({ category: "all" })}
                />
              )}
              {filters.dateFrom && filters.dateFrom !== DEFAULT_FILTERS.dateFrom && (
                <FilterPill
                  label={`From: ${filters.dateFrom}`}
                  onClear={() =>
                    setFilters({ dateFrom: DEFAULT_FILTERS.dateFrom })
                  }
                />
              )}
              {filters.dateTo && filters.dateTo !== DEFAULT_FILTERS.dateTo && (
                <FilterPill
                  label={`To: ${filters.dateTo}`}
                  onClear={() => setFilters({ dateTo: DEFAULT_FILTERS.dateTo })}
                />
              )}
              {filters.amountMin && (
                <FilterPill
                  label={`Min: ${filters.amountMin}`}
                  onClear={() => setFilters({ amountMin: "" })}
                />
              )}
              {filters.amountMax && (
                <FilterPill
                  label={`Max: ${filters.amountMax}`}
                  onClear={() => setFilters({ amountMax: "" })}
                />
              )}
              {filters.sort !== "date-desc" && (
                <FilterPill
                  label={`Sort: ${
                    SORT_OPTIONS.find((o) => o.value === filters.sort)?.label ??
                    filters.sort
                  }`}
                  onClear={() => setFilters({ sort: "date-desc" })}
                />
              )}
              <button
                type="button"
                onClick={clearAll}
                className="ml-auto inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-ink-soft underline-offset-4 hover:text-danger hover:underline"
              >
                <X className="h-3 w-3" strokeWidth={2.5} /> Clear all
              </button>
            </div>
          )}
        </Card>
      </div>

      <Card
        title={
          <span className="font-display tracking-tight">
            {filtered.length} transaction{filtered.length === 1 ? "" : "s"}
          </span>
        }
        action={
          <div className="flex items-center gap-2">
            {activeCount > 0 && (
              <Badge tone="primary">
                {activeCount} filter{activeCount === 1 ? "" : "s"} active
              </Badge>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => exportCsv(filtered, currency)}
              disabled={filtered.length === 0}
            >
              <Download className="h-4 w-4" /> Download CSV
            </Button>
          </div>
        }
      >
        <TransactionTable data={filtered} onDelete={onDeleteTx} />
      </Card>

      <RecurringSection />
    </div>
  );
}

/* ---------------------------------------------------------------------------
 * CSV export
 * ---------------------------------------------------------------------------
 * Pulled into the page component for now (it's a single call site) and
 * kept small: a header row, one row per transaction, and a Blob/anchor
 * download trigger. The heavy lifting lives in lib/csv.ts.
 *
 * The amount column uses the user's chosen currency and renders as
 * MAJOR units with a sign that mirrors what the user sees on screen
 * (expense = negative, income = positive). Excel users get exactly
 * the same picture they see in the table.
 * ---------------------------------------------------------------------------
 */
function exportCsv(rows: Transaction[], currency: CurrencyCode) {
  const headers = ["Date", "Type", "Category", "Note", "Amount"];
  const data = rows.map((t) => {
    const major = minorToMajor(t.amount, currency);
    // Match the on-screen sign: expense rows are negative.
    const signed = t.type === "expense" ? -major : major;
    return [
      t.date,
      t.type,
      getCategory(t.categoryId)?.name ?? t.categoryId,
      t.note ?? "",
      // Use plain string for Excel — toFixed(2) keeps 2 decimals.
      signed.toFixed(2),
    ];
  });
  downloadCsv(
    `mintly-transactions-${format(new Date(), "yyyy-MM-dd")}.csv`,
    serializeCsv(headers, data)
  );
}
