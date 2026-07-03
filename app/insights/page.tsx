"use client";
import { AlertTriangle, CalendarClock, Repeat, TrendingUp, TrendingDown } from "lucide-react";
import { format, parseISO } from "date-fns";
import { Card } from "@/components/ui/Primitives";
import { useCurrency } from "@/components/layout/CurrencyProvider";
import { useBudgets, useTransactions } from "@/hooks/useData";
import { getCategory } from "@/lib/categories";
import { formatMoney } from "@/lib/money";
import {
  anomalies,
  averageDailySpendThisMonth,
  inMonth,
  pctChange,
  projectedMonthEnd,
  recurringCandidates,
  topCategories,
  totalsFor,
} from "@/lib/analytics";
import { subMonths } from "date-fns";
import { AISummary } from "@/components/insights/AISummary";

export default function InsightsPage() {
  const { currency } = useCurrency();
  const tx = useTransactions();
  const budgets = useBudgets();

  const ref = new Date();
  const lastMonth = subMonths(ref, 1);
  const thisMonthTx = tx.data.filter((t) => inMonth(t, ref));
  const lastMonthTx = tx.data.filter((t) => inMonth(t, lastMonth));
  const totals = totalsFor(thisMonthTx);
  const lastTotals = totalsFor(lastMonthTx);

  const top3 = topCategories(tx.data, ref, 5);
  const anom = anomalies(tx.data).slice(0, 5);
  const recurring = recurringCandidates(tx.data).slice(0, 5);
  const avgDaily = averageDailySpendThisMonth(tx.data);
  const projected = projectedMonthEnd(tx.data);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Insights</h1>
        <p className="text-sm text-ink-soft">
          Smart, local analysis of your money — plus a friendly AI summary on top.
        </p>
      </div>

      <AISummary transactions={tx.data} budgets={budgets.data} currency={currency} />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card title="This month vs last">
          <ul className="space-y-3 text-sm">
            <li className="flex items-center justify-between">
              <span className="text-ink-soft">Income</span>
              <span className="flex items-center gap-1 font-medium">
                {pctChange(totals.income, lastTotals.income) >= 0 ? (
                  <TrendingUp className="h-4 w-4 text-primary-600" />
                ) : (
                  <TrendingDown className="h-4 w-4 text-danger" />
                )}
                {pctChange(totals.income, lastTotals.income).toFixed(0)}%
              </span>
            </li>
            <li className="flex items-center justify-between">
              <span className="text-ink-soft">Spending</span>
              <span className="flex items-center gap-1 font-medium">
                {pctChange(totals.expense, lastTotals.expense) >= 0 ? (
                  <TrendingUp className="h-4 w-4 text-danger" />
                ) : (
                  <TrendingDown className="h-4 w-4 text-primary-600" />
                )}
                {pctChange(totals.expense, lastTotals.expense).toFixed(0)}%
              </span>
            </li>
            <li className="flex items-center justify-between">
              <span className="text-ink-soft">Savings rate</span>
              <span className="font-medium">
                {totals.income > 0 ? Math.round((totals.net / totals.income) * 100) : 0}%
              </span>
            </li>
            <li className="flex items-center justify-between">
              <span className="text-ink-soft">Avg daily spend</span>
              <span className="font-medium tabular-nums">
                {formatMoney(avgDaily, currency, { compact: true })}
              </span>
            </li>
            <li className="flex items-center justify-between">
              <span className="text-ink-soft">Projected month-end</span>
              <span className="font-medium tabular-nums">
                {formatMoney(projected, currency, { compact: true })}
              </span>
            </li>
          </ul>
        </Card>

        <Card title="Top categories this month">
          {top3.length === 0 ? (
            <p className="py-3 text-sm text-ink-soft">No expenses yet.</p>
          ) : (
            <ul className="space-y-3 text-sm">
              {top3.map((t) => (
                <li key={t.category?.id ?? Math.random()} className="flex items-center gap-3">
                  <span
                    className="h-2.5 w-2.5 rounded-sm"
                    style={{ background: t.category?.color ?? "#999" }}
                  />
                  <span className="flex-1 truncate text-ink-soft">{t.category?.name ?? "—"}</span>
                  <span className="font-medium tabular-nums text-ink">
                    {formatMoney(t.amount, currency, { compact: true })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Recurring expenses detected">
          {recurring.length === 0 ? (
            <p className="py-3 text-sm text-ink-soft">
              We&apos;ll spot recurring charges as your history grows.
            </p>
          ) : (
            <ul className="space-y-3 text-sm">
              {recurring.map((r, i) => {
                const cat = getCategory(r.categoryId);
                return (
                  <li key={i} className="flex items-center gap-3">
                    <Repeat className="h-4 w-4 text-primary-600" />
                    <span className="flex-1 truncate text-ink-soft">
                      {cat?.name ?? r.categoryId} · {r.hits} months
                    </span>
                    <span className="font-medium tabular-nums">
                      {formatMoney(r.amount, currency, { compact: true })}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <Card title="Anomalies (spend > 2× category average)">
        {anom.length === 0 ? (
          <p className="py-3 text-sm text-ink-soft">
            Nothing unusual lately. Nice and consistent.
          </p>
        ) : (
          <ul className="divide-y divide-primary-100 text-sm">
            {anom.map((t) => {
              const cat = getCategory(t.categoryId);
              return (
                <li key={t.id} className="flex items-center gap-3 py-3">
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-amber-50 text-amber-700">
                    <AlertTriangle className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-ink">
                      {cat?.name ?? t.categoryId}
                      {t.note ? <span className="text-ink-soft"> · {t.note}</span> : null}
                    </p>
                    <p className="flex items-center gap-1 text-xs text-ink-soft">
                      <CalendarClock className="h-3 w-3" />
                      {format(parseISO(t.date), "MMM d, yyyy")}
                    </p>
                  </div>
                  <p className="font-semibold tabular-nums text-danger">
                    {formatMoney(t.amount, currency, { compact: true })}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
