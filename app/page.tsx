"use client";
import { useCallback, useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Landmark, PiggyBank, Receipt, Sparkles, TrendingUp, X } from "lucide-react";
import { format, subMonths } from "date-fns";
import clsx from "clsx";
import { Card, KpiCard, Button } from "@/components/ui/Primitives";
import { Modal } from "@/components/ui/Modal";
import { useTransactions, useBudgets, useLoans, useInvestments } from "@/hooks/useData";
import { useCurrency } from "@/components/layout/CurrencyProvider";
import { formatMoney } from "@/lib/money";
import {
  categoryMonthComparison,
  categoryMonthHistory,
  liftTransactions,
  monthlyTrend,
  pctChange,
  projectedMonthEnd,
  spendingByCategory,
  topCategories,
  totalsFor,
  type CategoryMonthComparison,
} from "@/lib/analytics";
import { planSummary } from "@/lib/investments";
import { SpendingByCategory } from "@/components/charts/SpendingByCategory";
import { MonthlyTrend } from "@/components/charts/MonthlyTrend";
import { MonthOverMonthImpl } from "@/components/charts/MonthOverMonth";
import { CategoryDetailChart } from "@/components/charts/CategoryDetailChart";
import { TransactionForm } from "@/components/transactions/TransactionForm";
import { TransactionTable } from "@/components/transactions/TransactionTable";
import { replaceAll } from "@/lib/localRepo";
import {
  SAMPLE_BUDGETS,
  SAMPLE_INVESTMENTS,
  SAMPLE_LOANS,
  SAMPLE_TX,
} from "@/lib/sampleData";

export default function Dashboard() {
  const { currency } = useCurrency();
  const tx = useTransactions();
  const budgets = useBudgets();
  const loans = useLoans();
  const inv = useInvestments();

  // Category detail modal state. When non-null, a row in the
  // "Month over month" card was clicked and we're showing a per-month
  // history chart for that category. The chart is rendered from the
  // live transactions store, so the modal stays in sync if the user
  // adds a new transaction while it's open (rare, but possible).
  const [detailCategory, setDetailCategory] =
    useState<CategoryMonthComparison | null>(null);

  // `ref` is the dashboard's "now" anchor. We initialize it once via
  // `useState` so it has a stable identity — every `useMemo` that uses
  // it (the analytics calls below) can list `ref` in its deps without
  // busting its cache on every render. Re-running the date math on
  // every parent re-render was the single biggest reason the dashboard
  // felt slow.
  const [ref] = useState(() => new Date());
  const lastMonth = useMemo(() => subMonths(ref, 1), [ref]);

  // Lift tx.data to a TxRow[] once per tx.data change. The analytics
  // functions take the lifted form so they can read `t.dateMs` without
  // re-parsing the date string on every comparison.
  const rows = useMemo(() => liftTransactions(tx.data), [tx.data]);

  // Number of months to show in the detail chart. 12 is a good default
  // — long enough to spot a seasonal pattern, short enough that the
  // chart stays readable.
  const HISTORY_MONTHS = 12;
  const detailHistory = useMemo(
    () =>
      detailCategory
        ? categoryMonthHistory(rows, detailCategory.categoryId, HISTORY_MONTHS, ref)
        : [],
    [detailCategory, rows, ref]
  );

  // Month bounds are O(1) to compute and previously were inside `inMonth`
  // for every tx on every analytics call. Hoisted + memoized here so the
  // month-filter passes below stay cheap.
  const thisMonthBounds = useMemo(
    () => ({ startMs: new Date(ref.getFullYear(), ref.getMonth(), 1).getTime(), endMs: new Date(ref.getFullYear(), ref.getMonth() + 1, 0, 23, 59, 59, 999).getTime() }),
    [ref]
  );
  const lastMonthBounds = useMemo(
    () => ({ startMs: new Date(lastMonth.getFullYear(), lastMonth.getMonth(), 1).getTime(), endMs: new Date(lastMonth.getFullYear(), lastMonth.getMonth() + 1, 0, 23, 59, 59, 999).getTime() }),
    [lastMonth]
  );

  const thisMonthTx = useMemo(
    () => rows.filter((t) => t.dateMs >= thisMonthBounds.startMs && t.dateMs <= thisMonthBounds.endMs),
    [rows, thisMonthBounds]
  );
  const lastMonthTx = useMemo(
    () => rows.filter((t) => t.dateMs >= lastMonthBounds.startMs && t.dateMs <= lastMonthBounds.endMs),
    [rows, lastMonthBounds]
  );

  const totals = useMemo(() => totalsFor(thisMonthTx), [thisMonthTx]);
  const lastTotals = useMemo(() => totalsFor(lastMonthTx), [lastMonthTx]);
  const trend = useMemo(() => monthlyTrend(rows, 6, ref), [rows, ref]);
  const byCat = useMemo(() => spendingByCategory(rows, ref), [rows, ref]);
  const top3 = useMemo(() => topCategories(rows, ref, 3), [rows, ref]);
  const projection = useMemo(() => projectedMonthEnd(rows), [rows]);
  // Per-category month-over-month breakdown for the new "Month over
  // month" card. Pre-sorted by the largest of the two months, so the
  // card always leads with the categories the user actually uses.
  const momByCategory = useMemo(
    () => categoryMonthComparison(rows, ref),
    [rows, ref]
  );
  // Headline summary numbers for the card. We render the totals inline
  // in the card body so the user can see "spent 12% less than last
  // month" alongside the per-category breakdown — the per-category
  // numbers alone are easy to miss the overall trend.
  const momPct = pctChange(totals.expense, lastTotals.expense);
  const momDelta = totals.expense - lastTotals.expense;

  // Outstanding loan principal — same formula the loans page uses, but
  // summed across all loans. For each loan: principal − (sum of paid-EMI
  // transaction amounts). We rely on the transactions store as the
  // source of truth for which months are paid and how much was paid,
  // so the number here stays in sync with what the user sees on /loans
  // the moment they mark or unmark an EMI.
  const loanOutstanding = useMemo(() => {
    // Group the tx by loanId once, O(rows), so the inner loop per loan
    // is O(paid transactions for that loan) instead of O(all rows).
    const paidByLoan = new Map<string, number>();
    for (const t of rows) {
      if (t.loanId && t.loanMonthIndex != null) {
        paidByLoan.set(t.loanId, (paidByLoan.get(t.loanId) ?? 0) + t.amount);
      }
    }
    let out = 0;
    for (const l of loans.data) {
      const paid = paidByLoan.get(l.id) ?? 0;
      out += Math.max(0, l.principal - paid);
    }
    return out;
  }, [loans.data, rows]);
  const monthlyEmiTotal = useMemo(() => {
    let emi = 0;
    for (const l of loans.data) {
      // Use a quick in-place EMI calc: principal * r * (1+r)^n / ((1+r)^n - 1).
      // Done here to avoid pulling buildAmortization (which also tracks
      // extra payments) just for a header figure.
      const r = l.annualRate / 12 / 100;
      const n = l.tenureMonths;
      if (l.principal <= 0 || n <= 0) continue;
      if (r === 0) {
        emi += Math.round(l.principal / n);
      } else {
        const pow = Math.pow(1 + r, n);
        emi += Math.round((l.principal * r * pow) / (pow - 1));
      }
    }
    return emi;
  }, [loans.data]);

  // Investment projection — sum of final future value across all plans
  // (compounded at each plan's rate/years). Total invested is the
  // smaller of the two for any positive-return plan, so we show the
  // difference ("projected gains") as a hint.
  const investmentSummary = useMemo(() => {
    let finalValue = 0;
    let invested = 0;
    for (const p of inv.data) {
      const s = planSummary(p);
      finalValue += s.finalValue;
      invested += s.invested;
    }
    return { finalValue, invested, gains: finalValue - invested };
  }, [inv.data]);

  // Stable callback so the memoized <TransactionTable> doesn't see a
  // new `onDelete` reference on every render and skip its cache.
  const onDeleteTx = useCallback((id: string) => tx.remove(id), [tx]);

  const loadSample = () => {
    if (tx.data.length > 0) {
      const ok = window.confirm("Replace existing data with sample data?");
      if (!ok) return;
    }
    replaceAll({
      transactions: SAMPLE_TX,
      budgets: SAMPLE_BUDGETS,
      loans: SAMPLE_LOANS,
      investments: SAMPLE_INVESTMENTS,
    });
    window.dispatchEvent(new Event("fa:change"));
  };

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-ink">
            <span className="gradient-text">Dashboard</span>
          </h1>
          <p className="text-sm text-ink-soft">
            Your money at a glance, updated as you type.
          </p>
        </div>
        {tx.data.length === 0 && (
          <Button onClick={loadSample}>
            <Sparkles className="h-4 w-4" /> Load sample data
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {[
          {
            key: "income",
            label: "This month — Income",
            amount: totals.income,
            hint: (
              <span className="inline-flex items-center gap-1">
                <ArrowUpRight className="h-3 w-3" />
                {pctChange(totals.income, lastTotals.income).toFixed(0)}% vs last month
              </span>
            ),
            tone: "income" as const,
            icon: <ArrowUpRight className="h-5 w-5" />,
            delay: 0,
          },
          {
            key: "expense",
            label: "This month — Spending",
            amount: totals.expense,
            hint: (
              <span className="inline-flex items-center gap-1">
                <ArrowDownLeft className="h-3 w-3" />
                {pctChange(totals.expense, lastTotals.expense).toFixed(0)}% vs last month
              </span>
            ),
            tone: "expense" as const,
            icon: <ArrowDownLeft className="h-5 w-5" />,
            delay: 80,
          },
          {
            key: "net",
            label: "Net this month",
            amount: totals.net,
            hint: "Income − spending",
            tone: "default" as const,
            icon: <PiggyBank className="h-5 w-5" />,
            delay: 160,
          },
          {
            key: "projected",
            label: "Projected month-end spend",
            amount: projection,
            hint: "Based on current pace",
            tone: "default" as const,
            icon: <Receipt className="h-5 w-5" />,
            delay: 240,
          },
          {
            key: "loan-outstanding",
            label: "Loan outstanding",
            amount: loanOutstanding,
            // No % change here — outstanding goes DOWN as you pay, which
            // would always read as a "decrease" badge. Show the EMI
            // outgo as the secondary line instead, so the user can see
            // the monthly cash drain at a glance.
            hint:
              loans.data.length === 0
                ? "No loans"
                : `${loans.data.length} loan${loans.data.length > 1 ? "s" : ""} · ${formatMoney(monthlyEmiTotal, currency, { compact: true })} EMI/mo`,
            tone: "default" as const,
            icon: <Landmark className="h-5 w-5" />,
            delay: 320,
          },
          {
            key: "investments",
            label: "Investments — projected",
            amount: investmentSummary.finalValue,
            hint:
              inv.data.length === 0
                ? "No plans"
                : `+${formatMoney(investmentSummary.gains, currency, { compact: true })} gains · ${formatMoney(investmentSummary.invested, currency, { compact: true })} invested`,
            tone: "default" as const,
            icon: <TrendingUp className="h-5 w-5" />,
            delay: 400,
          },
        ].map((k) => (
          <div
            key={k.key}
            className="animate-enter"
            style={{ animationDelay: `${k.delay}ms` }}
          >
            <KpiCard
              label={k.label}
              numericValue={k.amount}
              format={(n) => formatMoney(Math.round(n), currency, { compact: true })}
              hint={k.hint}
              tone={k.tone}
              icon={k.icon}
              display
              roll={false}
            />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card title="Spending by category" className="lg:col-span-2 animate-enter" >
          <SpendingByCategory data={byCat} />
        </Card>
        <Card title="Quick add" className="animate-enter" >
          <TransactionForm />
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card title="Monthly trend" className="lg:col-span-2 animate-enter">
          <MonthlyTrend data={trend} />
        </Card>
        <Card title="Top categories this month" className="animate-enter">
          {top3.length === 0 ? (
            <p className="py-6 text-center text-sm text-ink-soft">No expenses yet.</p>
          ) : (
            <ul className="space-y-3">
              {top3.map((t, i) => (
                <li
                  key={i}
                  className="flex items-center gap-3 rounded-xl p-2 transition-colors duration-200 hover:bg-primary-50/50 dark:hover:bg-primary-tint"
                >
                  <span
                    className="h-9 w-9 shrink-0 rounded-xl"
                    style={{ background: (t.category?.color ?? "#999") + "22" }}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">
                      {t.category?.name ?? "—"}
                    </p>
                    <p className="text-xs text-ink-soft">#{i + 1} this month</p>
                  </div>
                  <p className="text-sm font-semibold tabular-nums text-ink">
                    {formatMoney(t.amount, currency, { compact: true })}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card
        title="Month over month — by category"
        className="animate-enter"
        tone="elevated"
        action={
          // Headline figure for the whole card: how much MORE / LESS
          // the user spent this month vs last, regardless of which
          // category it was in. Sits in the Card's `action` slot so
          // it reads as a summary rather than another row.
          <span
            className={clsx(
              "inline-flex items-baseline gap-1 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums",
              momDelta < 0 && "bg-primary-50 text-primary-700 dark:bg-primary-tint dark:text-primary-300",
              momDelta > 0 && "bg-red-50 text-danger dark:bg-danger-tint",
              momDelta === 0 && "bg-primary-50/40 text-ink-soft dark:bg-primary-tint"
            )}
          >
            {momDelta < 0 ? "↓" : momDelta > 0 ? "↑" : "·"}
            {momPct === 0 && totals.expense === 0 && lastTotals.expense === 0
              ? "no spend"
              : `${Math.abs(momPct).toFixed(0)}% vs last month`}
          </span>
        }
      >
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_2fr]">
          <div className="rounded-2xl border border-primary-100 bg-primary-50/30 p-4 dark:border-border dark:bg-primary-tint">
            <p className="text-xs uppercase tracking-wide text-ink-soft">
              This month
            </p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">
              {formatMoney(totals.expense, currency, { compact: true })}
            </p>
            <p className="mt-3 text-xs uppercase tracking-wide text-ink-soft">
              Last month
            </p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-ink-soft">
              {formatMoney(lastTotals.expense, currency, { compact: true })}
            </p>
            {momDelta !== 0 && (
              <p
                className={clsx(
                  "mt-3 text-xs font-medium tabular-nums",
                  momDelta < 0 ? "text-primary-700" : "text-danger"
                )}
              >
                {momDelta < 0 ? "−" : "+"}
                {formatMoney(Math.abs(momDelta), currency, { compact: true })}{" "}
                {momDelta < 0 ? "less" : "more"} than last month
              </p>
            )}
          </div>
          <MonthOverMonthImpl
            data={momByCategory}
            lastMonthLabel={format(lastMonth, "MMM")}
            thisMonthLabel={format(ref, "MMM")}
            onSelect={(row) => setDetailCategory(row)}
          />
        </div>
      </Card>

      <Card
        title="Recent transactions"
        action={
          <a
            href="/transactions"
            className="text-sm font-medium text-primary-600 underline-offset-4 transition-all hover:text-primary-700 hover:underline"
          >
            See all →
          </a>
        }
        className="animate-enter"
      >
        <TransactionTable
          data={tx.data.slice(0, 6)}
          onDelete={onDeleteTx}
          empty="Add your first transaction with the form above."
        />
      </Card>

      {detailCategory && (
        <CategoryDetailModal
          category={detailCategory}
          history={detailHistory}
          onClose={() => {
            setDetailCategory(null);
            // Drop focus from the row that opened the modal — otherwise
            // the focus-visible highlight stays on the row after the
            // modal closes, which reads as a stuck "selected" state in
            // dark mode.
            if (typeof document !== "undefined" && document.activeElement instanceof HTMLElement) {
              document.activeElement.blur();
            }
          }}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// CategoryDetailModal
// ---------------------------------------------------------------------------
// Shown when the user clicks a category row in the "Month over month"
// card. Wrapped in the shared <Modal> primitive so the backdrop fade +
// dialog scale-in are consistent with the rest of the app.
function CategoryDetailModal({
  category,
  history,
  onClose,
}: {
  category: CategoryMonthComparison;
  history: { month: string; amount: number; date: Date }[];
  onClose: () => void;
}) {
  return (
    <Modal open onClose={onClose} labelledBy="cat-detail-title" className="max-w-2xl">
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <span
            className="h-9 w-9 shrink-0 rounded-xl"
            style={{ background: category.color + "33" }}
            aria-hidden
          />
          <div>
            <h2
              id="cat-detail-title"
              className="font-display text-lg font-semibold tracking-tight text-ink"
            >
              {category.name} — last {history.length} months
            </h2>
            <p className="mt-0.5 text-xs text-ink-soft">
              How your spending in this category has trended over time.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="rounded-lg p-1 text-ink-soft transition-colors duration-200 hover:bg-primary-tint hover:text-ink"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-4">
        <CategoryDetailChart
          data={history}
          categoryName={category.name}
          categoryColor={category.color}
        />
      </div>

      <div className="mt-5 flex justify-end">
        <Button variant="ghost" onClick={onClose}>
          Close
        </Button>
      </div>
    </Modal>
  );
}
