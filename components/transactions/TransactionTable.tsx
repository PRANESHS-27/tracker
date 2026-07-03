"use client";
import { memo } from "react";
import { format, parseISO } from "date-fns";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Primitives";
import { CATEGORY_BY_ID, FALLBACK_CATEGORY_COLOR } from "@/lib/categories";
import { useCurrency } from "@/components/layout/CurrencyProvider";
import { formatMoney } from "@/lib/money";
import type { Transaction } from "@/types";

// Memoized so a parent re-render (e.g. dashboard form typing) doesn't
// re-render every row in a 200-row table. The `data` reference is
// stable for callers that go through `useTransactions()` + a `useMemo`
// filter, and the parent page passes a stable `onDelete` via useCallback.
export const TransactionTable = memo(function TransactionTable({
  data,
  onDelete,
  empty,
}: {
  data: Transaction[];
  onDelete: (id: string) => void;
  empty?: React.ReactNode;
}) {
  const { currency } = useCurrency();
  if (data.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-primary-100 bg-primary-50/30 p-8 text-center text-sm text-ink-soft dark:border-border dark:bg-primary-tint">
        {empty ?? "No transactions yet."}
      </div>
    );
  }
  return (
    <div className="overflow-x-auto rounded-xl border border-primary-100 dark:border-border">
      <table className="w-full text-sm">
        <thead className="bg-primary-50/60 text-left text-xs uppercase tracking-wide text-ink-soft dark:bg-surface-2">
          <tr>
            <th className="px-4 py-3">Date</th>
            <th className="px-4 py-3">Category</th>
            <th className="px-4 py-3">Note</th>
            <th className="px-4 py-3 text-right">Amount</th>
            <th className="w-10 px-4 py-3"></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-primary-100 dark:divide-border">
          {data.map((t) => {
            // O(1) Map lookup, no more `find` per row.
            const cat = CATEGORY_BY_ID.get(t.categoryId);
            return (
              <tr key={t.id} className="hover:bg-primary-50/40 dark:hover:bg-primary-tint">
                <td className="px-4 py-3 text-ink-soft">
                  {format(parseISO(t.date), "MMM d")}
                </td>
                <td className="px-4 py-3">
                  <span
                    className="mr-2 inline-block h-2 w-2 rounded-full"
                    style={{ background: cat?.color ?? FALLBACK_CATEGORY_COLOR }}
                  />
                  {cat?.name ?? t.categoryId}
                </td>
                <td className="px-4 py-3 text-ink-soft">{t.note ?? "—"}</td>
                <td
                  className={`px-4 py-3 text-right font-semibold tabular-nums ${
                    t.type === "income" ? "text-primary-700" : "text-danger"
                  }`}
                >
                  {t.type === "income" ? "+" : "−"}
                  {formatMoney(t.amount, currency)}
                </td>
                <td className="px-4 py-3 text-right">
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label="Delete"
                    onClick={() => onDelete(t.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
});
