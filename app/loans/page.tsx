"use client";
import { useEffect, useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import { Check, Landmark, Plus, Trash2, X } from "lucide-react";
import clsx from "clsx";
import { Badge, Button, Card, Input, Label, Select } from "@/components/ui/Primitives";
import { useCurrency } from "@/components/layout/CurrencyProvider";
import { useLoans, useTransactions } from "@/hooks/useData";
import { formatMoney, majorToMinor, minorToMajor } from "@/lib/money";
import {
  buildAmortization,
  calculateEMI,
  compareExtraPayment,
  loanSummary,
} from "@/lib/loans";
import { LoanAmortizationChart } from "@/components/charts/LoanAmortization";

export default function LoansPage() {
  const { currency } = useCurrency();
  const loans = useLoans();
  const tx = useTransactions();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [extra, setExtra] = useState<Record<string, string>>({});

  const [name, setName] = useState("New Loan");
  const [principal, setPrincipal] = useState("100000");
  const [annualRate, setAnnualRate] = useState("9");
  const [tenureMonths, setTenureMonths] = useState("36");
  const [startDate, setStartDate] = useState(format(new Date(), "yyyy-MM-dd"));

  // Live preview of EMI while typing the form.
  const liveEmi = useMemo(() => {
    const p = majorToMinor(Number(principal) || 0, currency);
    const n = Math.max(0, Math.floor(Number(tenureMonths) || 0));
    const r = Number(annualRate) || 0;
    return calculateEMI(p, r, n);
  }, [principal, annualRate, tenureMonths, currency]);

  const [adding, setAdding] = useState(false);

  const add = () => {
    const p = majorToMinor(Number(principal) || 0, currency);
    const n = Math.max(1, Math.floor(Number(tenureMonths) || 1));
    if (p <= 0 || n <= 0) return;
    setAdding(true);
    // Optimistic: the new loan appears instantly; the spinner is a brief
    // "click registered" cue while the background sync runs.
    loans.add({
      name,
      principal: p,
      annualRate: Number(annualRate) || 0,
      tenureMonths: n,
      startDate,
    });
    setName("New Loan");
    window.setTimeout(() => setAdding(false), 400);
  };

  const selected = useMemo(
    () => loans.data.find((l) => l.id === selectedId) ?? loans.data[0] ?? null,
    [loans.data, selectedId]
  );

  const summary = useMemo(() => (selected ? loanSummary(selected) : null), [selected]);
  const rows = useMemo(() => (selected ? buildAmortization(selected) : []), [selected]);

  // Paid-month state is derived from the transactions store. This means
  // deleting a linked transaction from /transactions will appear here as
  // "unpaid" — the loan page always reflects the latest truth. We use a
  // Set for O(1) lookup inside the schedule list render.
  //
  // The filter is intentionally tight: a row only counts as "paid" if it
  // matches the SELECTED loan, has a numeric `loanMonthIndex`, AND that
  // index is inside the loan's tenure window. This blocks a subtle bug
  // where leftover transactions from before the feature existed (or
  // transactions whose loanId was orphaned) would otherwise flood the
  // schedule with phantom "paid" rows. It also keeps the counter
  // honest — out-of-range indices can't inflate the X / Y display.
  const paidSet = useMemo(() => {
    if (!selected) return new Set<number>();
    const set = new Set<number>();
    for (const t of tx.data) {
      if (t.loanId !== selected.id) continue;
      if (t.loanMonthIndex == null) continue;
      const m = t.loanMonthIndex;
      if (!Number.isFinite(m) || m < 1 || m > selected.tenureMonths) continue;
      set.add(m);
    }
    return set;
  }, [selected, tx.data]);

  // Sum of the actual transaction amounts for paid months — NOT the
  // schedule's `r.payment`. The user can pay more or less than the EMI
  // (e.g. a partial payment, or a lump-sum catch-up after a tight month),
  // and the "Remaining" should reflect the real cash that's left to pay.
  // Same tight filter as paidSet so the math can't be inflated by stray
  // transactions.
  const paidSum = useMemo(() => {
    if (!selected) return 0;
    let sum = 0;
    for (const t of tx.data) {
      if (t.loanId !== selected.id) continue;
      if (t.loanMonthIndex == null) continue;
      const m = t.loanMonthIndex;
      if (!Number.isFinite(m) || m < 1 || m > selected.tenureMonths) continue;
      sum += t.amount;
    }
    return sum;
  }, [selected, tx.data]);

  const remainingBalance = useMemo(() => {
    if (!selected) return 0;
    return Math.max(0, selected.principal - paidSum);
  }, [selected, paidSum]);

  // Modal state for the "Mark paid" amount prompt. We track which month
  // is being paid and pre-fill the input with that month's EMI.
  const [paying, setPaying] = useState<{
    monthIndex: number;
    amountMinor: number;
    emiMinor: number;
  } | null>(null);
  const [payingAmount, setPayingAmount] = useState<string>("");
  const [payingDate, setPayingDate] = useState<string>(format(new Date(), "yyyy-MM-dd"));
  // Inline error from the last failed write (e.g. un-applied SQL
  // migration → Supabase rejects the insert). Shown in the modal so the
  // user has a clear reason why the click "did nothing" instead of
  // having to open the dev console.
  const [payingError, setPayingError] = useState<string | null>(null);
  const [payingBusy, setPayingBusy] = useState(false);

  const openMarkPaid = (monthIndex: number, emiMinor: number) => {
    setPaying({ monthIndex, amountMinor: emiMinor, emiMinor });
    // Pre-fill the amount input in MAJOR units (the user's familiar form).
    setPayingAmount((emiMinor / 100).toString());
    setPayingDate(format(new Date(), "yyyy-MM-dd"));
    setPayingError(null);
  };

  const closeMarkPaid = () => {
    setPaying(null);
    setPayingAmount("");
    setPayingError(null);
  };

  const confirmMarkPaid = async () => {
    if (!paying || !selected) return;
    const major = Number(payingAmount);
    if (!isFinite(major) || major <= 0) return;
    // Convert entered major amount (in the user's currency) to minor units.
    // We use the same majorToMinor helper the form uses, so the value
    // matches what the form would store if the user typed it in.
    const amountMinor = majorToMinor(major, currency);
    setPayingBusy(true);
    setPayingError(null);
    const result = await loans.markPaid(
      selected.id,
      paying.monthIndex,
      amountMinor,
      payingDate,
      selected.name
    );
    setPayingBusy(false);
    if (!result || result.ok) {
      closeMarkPaid();
      return;
    }
    // Keep the modal open and surface the error. The optimistic temp row
    // has already been reverted, so the user can retry (after applying
    // the SQL migration, for example) without leftover state.
    const errMsg =
      "error" in result && typeof result.error === "string"
        ? result.error
        : "Could not save the payment. The linked transaction was not created.";
    setPayingError(errMsg);
  };

  const compare = useMemo(() => {
    if (!selected) return null;
    const e = Number(extra[selected.id] ?? selected.extraPayment ?? 0);
    if (!isFinite(e) || e <= 0) return null;
    return compareExtraPayment(selected, majorToMinor(e, currency));
  }, [selected, extra, currency]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Loans</h1>
        <p className="text-sm text-ink-soft">
          Track EMIs, see payoff dates, and explore what extra payments can save you.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card title="Add a loan" className="lg:col-span-1">
          <div className="space-y-3">
            <div>
              <Label htmlFor="ln">Name</Label>
              <Input id="ln" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="lp">Principal</Label>
                <Input
                  id="lp"
                  type="number"
                  step="0.01"
                  value={principal}
                  onChange={(e) => setPrincipal(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="lr">Annual rate %</Label>
                <Input
                  id="lr"
                  type="number"
                  step="0.01"
                  value={annualRate}
                  onChange={(e) => setAnnualRate(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="lt">Tenure (months)</Label>
                <Input
                  id="lt"
                  type="number"
                  value={tenureMonths}
                  onChange={(e) => setTenureMonths(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="ld">Start date</Label>
                <Input
                  id="ld"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
            </div>
            <div className="rounded-xl border border-primary-100 bg-primary-50/40 p-3 text-sm dark:border-border dark:bg-primary-tint">
              <p className="text-ink-soft">Estimated EMI</p>
              <p className="text-xl font-semibold text-primary-700 tabular-nums">
                {formatMoney(liveEmi, currency)}
                <span className="ml-1 text-xs font-normal text-ink-soft">/ month</span>
              </p>
            </div>
            <Button onClick={add} className="w-full" disabled={adding}>
              {adding ? (
                <span className="h-4 w-4 animate-spin-slow rounded-full border-2 border-white/40 border-t-white" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              {adding ? "Adding…" : "Add loan"}
            </Button>
          </div>
        </Card>

        <Card title="Your loans" className="lg:col-span-2">
          {loans.data.length === 0 ? (
            <p className="py-6 text-center text-sm text-ink-soft">
              No loans yet. Add one on the left to see your EMI and amortization.
            </p>
          ) : (
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {loans.data.map((l) => {
                const s = loanSummary(l);
                const isActive = (selected?.id ?? loans.data[0]?.id) === l.id;
                return (
                  <li key={l.id}>
                    <button
                      onClick={() => setSelectedId(l.id)}
                      className={`w-full rounded-2xl border p-4 text-left transition ${
                        isActive
                          ? "border-primary-500 bg-primary-50/50 shadow-soft dark:bg-primary-tint"
                          : "border-primary-100 bg-surface hover:bg-primary-50/30 dark:border-border dark:hover:bg-primary-tint"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary-50 text-primary-600 dark:bg-primary-tint dark:text-primary-300">
                          <Landmark className="h-5 w-5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-ink">{l.name}</p>
                          <p className="text-xs text-ink-soft">
                            {formatMoney(l.principal, currency, { compact: true })} · {l.annualRate}% · {l.tenureMonths}m
                          </p>
                        </div>
                        <Badge tone="success">EMI {formatMoney(s.emi, currency, { compact: true })}</Badge>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      {selected && summary && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Card>
              <p className="text-xs uppercase tracking-wide text-ink-soft">Monthly EMI</p>
              <p className="mt-1 text-2xl font-semibold text-ink">
                {formatMoney(summary.emi, currency, { compact: true })}
              </p>
            </Card>
            <Card>
              <p className="text-xs uppercase tracking-wide text-ink-soft">Total interest</p>
              <p className="mt-1 text-2xl font-semibold text-danger">
                {formatMoney(summary.totalInterest, currency, { compact: true })}
              </p>
            </Card>
            <Card>
              <p className="text-xs uppercase tracking-wide text-ink-soft">Total payment</p>
              <p className="mt-1 text-2xl font-semibold text-ink">
                {formatMoney(summary.totalPayment, currency, { compact: true })}
              </p>
            </Card>
            <Card>
              <p className="text-xs uppercase tracking-wide text-ink-soft">Payoff</p>
              <p className="mt-1 text-2xl font-semibold text-primary-700">
                {format(parseISO(summary.payoffDate + "-01"), "MMM yyyy")}
              </p>
              <p className="text-xs text-ink-soft">{summary.monthsToPayoff} months</p>
            </Card>
            <Card>
              <p className="text-xs uppercase tracking-wide text-ink-soft">Paid</p>
              <p className="mt-1 text-2xl font-semibold text-primary-700">
                {paidSet.size} / {selected.tenureMonths}
              </p>
              <p className="text-xs text-ink-soft">months</p>
            </Card>
            <Card>
              <p className="text-xs uppercase tracking-wide text-ink-soft">Remaining</p>
              <p className="mt-1 text-2xl font-semibold text-ink tabular-nums">
                {formatMoney(remainingBalance, currency, { compact: true })}
              </p>
              <p className="text-xs text-ink-soft">
                of {formatMoney(selected.principal, currency, { compact: true })}
              </p>
            </Card>
          </div>

          <Card title={`Amortization — ${selected.name}`}>
            <LoanAmortizationChart rows={rows} />
            <div className="mt-4 max-h-72 overflow-y-auto rounded-xl border border-primary-100">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-primary-50/60 text-ink-soft dark:bg-surface-2">
                  <tr>
                    <th className="px-3 py-2 text-left">Month</th>
                    <th className="px-3 py-2 text-left">Date</th>
                    <th className="px-3 py-2 text-right">Payment</th>
                    <th className="px-3 py-2 text-right">Principal</th>
                    <th className="px-3 py-2 text-right">Interest</th>
                    <th className="px-3 py-2 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-primary-100">
                  {rows.map((r) => (
                    <tr key={r.monthIndex} className="hover:bg-primary-50/40 dark:divide-border dark:hover:bg-primary-tint">
                      <td className="px-3 py-2 text-ink-soft">{r.monthIndex}</td>
                      <td className="px-3 py-2 text-ink-soft">{r.date}</td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {formatMoney(r.payment, currency, { compact: true })}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-primary-700">
                        {formatMoney(r.principal, currency, { compact: true })}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-danger">
                        {formatMoney(r.interest, currency, { compact: true })}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {formatMoney(r.balance, currency, { compact: true })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card
            title="EMI schedule"
            action={
              paidSet.size > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (
                      window.confirm(
                        `Reset all ${paidSet.size} paid month${paidSet.size > 1 ? "s" : ""} for ${selected.name}? The linked transactions will be removed.`
                      )
                    ) {
                      loans.unmarkAllPaid(selected.id);
                    }
                  }}
                  className="text-xs font-medium text-ink-soft underline-offset-2 hover:text-danger hover:underline"
                >
                  Reset paid months
                </button>
              )
            }
          >
            <p className="mb-3 text-xs text-ink-soft">
              Tap <span className="font-medium text-ink">&ldquo;Mark paid&rdquo;</span> to record this
              month&apos;s EMI. You can pay extra or less than the scheduled amount — the
              transaction will reflect the real amount, and the &ldquo;Remaining&rdquo; balance
              updates instantly.
            </p>
            <ul className="max-h-[28rem] overflow-y-auto divide-y divide-primary-100 rounded-xl border border-primary-100">
              {rows.map((r) => {
                const isPaid = paidSet.has(r.monthIndex);
                // Find the actual paid amount (may differ from the schedule
                // EMI if the user paid extra or partial). Shown as a hint
                // on the Paid button so they can see what they actually paid.
                // Same `loanId + valid monthIndex` filter as paidSet so we
                // never pick up an orphaned row from a previous loan.
                const actualPaid = isPaid
                  ? tx.data.find(
                      (t) =>
                        t.loanId === selected.id &&
                        t.loanMonthIndex === r.monthIndex
                    )
                  : null;
                return (
                  <li
                    key={r.monthIndex}
                    className={clsx(
                      "flex items-center gap-3 px-3 py-2 text-sm transition",
                      isPaid ? "bg-primary-50/60 dark:bg-primary-tint" : "hover:bg-primary-50/30 dark:hover:bg-primary-tint"
                    )}
                  >
                    <span
                      className={clsx(
                        "grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 transition",
                        isPaid
                          ? "border-primary-600 bg-primary-600 text-white"
                          : "border-primary-200 bg-surface text-primary-200 dark:border-border"
                      )}
                      aria-hidden
                    >
                      <Check className="h-4 w-4" strokeWidth={3} />
                    </span>
                    <span className="w-12 shrink-0 text-ink-soft tabular-nums">
                      #{r.monthIndex}
                    </span>
                    <span className="flex-1 text-ink">
                      {format(parseISO(r.date + "-01"), "MMM yyyy")}
                    </span>
                    <span className="font-medium tabular-nums text-ink">
                      {formatMoney(r.payment, currency)}
                    </span>
                    <span className="w-36 shrink-0 text-right">
                      {isPaid ? (
                        <div className="flex flex-col items-end gap-0.5">
                          <Badge tone="success">Paid</Badge>
                          {actualPaid &&
                            actualPaid.amount !== r.payment && (
                              <span className="text-[10px] text-ink-soft tabular-nums">
                                {formatMoney(actualPaid.amount, currency, { compact: true })}
                              </span>
                            )}
                          <button
                            type="button"
                            onClick={() =>
                              loans.unmarkPaid(selected.id, r.monthIndex)
                            }
                            className="text-[10px] text-ink-soft underline hover:text-danger"
                          >
                            Undo
                          </button>
                        </div>
                      ) : (
                        <Button
                          variant="ghost"
                          className="h-7 px-2 text-xs"
                          onClick={() => openMarkPaid(r.monthIndex, r.payment)}
                        >
                          Mark paid
                        </Button>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card title="What if you paid extra?">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <Label htmlFor="extra">Extra per month</Label>
                <Input
                  id="extra"
                  type="number"
                  step="0.01"
                  min="0"
                  value={extra[selected.id] ?? (selected.extraPayment ? (selected.extraPayment / 100).toString() : "")}
                  onChange={(e) =>
                    setExtra((m) => ({ ...m, [selected.id]: e.target.value }))
                  }
                  placeholder="0.00"
                />
              </div>
              <Button
                variant="ghost"
                onClick={() => loans.remove(selected.id)}
                className="ml-auto"
              >
                <Trash2 className="h-4 w-4" /> Delete loan
              </Button>
            </div>
            {compare ? (
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-primary-100 bg-primary-50/40 p-3 dark:border-border dark:bg-primary-tint">
                  <p className="text-xs text-ink-soft">Months saved</p>
                  <p className="text-xl font-semibold text-primary-700">
                    {compare.monthsSaved} months
                  </p>
                </div>
                <div className="rounded-xl border border-primary-100 bg-primary-50/40 p-3 dark:border-border dark:bg-primary-tint">
                  <p className="text-xs text-ink-soft">Interest saved</p>
                  <p className="text-xl font-semibold text-primary-700">
                    {formatMoney(compare.interestSaved, currency, { compact: true })}
                  </p>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-sm text-ink-soft">
                Enter an extra amount to see how many months and how much interest you can save.
              </p>
            )}
          </Card>
        </div>
      )}

      {paying && (
        <MarkPaidModal
          monthIndex={paying.monthIndex}
          emiMinor={paying.emiMinor}
          currency={currency}
          amount={payingAmount}
          date={payingDate}
          error={payingError}
          busy={payingBusy}
          onAmountChange={setPayingAmount}
          onDateChange={setPayingDate}
          onCancel={closeMarkPaid}
          onConfirm={confirmMarkPaid}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// MarkPaidModal
// ---------------------------------------------------------------------------
// A focused overlay that prompts for the actual amount paid and the date.
// Pre-fills the amount with the scheduled EMI so a typical user can just
// hit "Confirm". A user paying extra enters the higher number; a user
// paying partial enters a smaller one. The transaction is created with
// the entered amount (in minor units, converted via majorToMinor), and
// the loan page's "Remaining" balance auto-adjusts because `paidSum` is
// derived from the live transactions list.
function MarkPaidModal({
  monthIndex,
  emiMinor,
  currency,
  amount,
  date,
  onAmountChange,
  onDateChange,
  onCancel,
  onConfirm,
  error,
  busy,
}: {
  monthIndex: number;
  emiMinor: number;
  currency: import("@/types").CurrencyCode;
  amount: string;
  date: string;
  onAmountChange: (v: string) => void;
  onDateChange: (v: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
  error: string | null;
  busy: boolean;
}) {
  // Esc closes the modal — standard a11y expectation. We don't trap focus
  // formally, but the input is the first/only tabbable thing after the
  // buttons, so a quick Tab+Enter from the input confirms.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  const major = Number(amount);
  const valid = isFinite(major) && major > 0;
  const extraMajor = valid ? Math.max(0, major - minorToMajor(emiMinor, currency)) : 0;
  const isPartial = valid && major < minorToMajor(emiMinor, currency);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mark-paid-title"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-surface p-5 shadow-soft"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <div>
            <h2
              id="mark-paid-title"
              className="text-base font-semibold text-ink"
            >
              Mark EMI #{monthIndex} as paid
            </h2>
            <p className="mt-1 text-xs text-ink-soft">
              Scheduled EMI: <span className="font-medium text-ink">{formatMoney(emiMinor, currency)}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close"
            className="rounded-lg p-1 text-ink-soft hover:bg-primary-50 hover:text-ink dark:hover:bg-primary-tint"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <div>
            <Label htmlFor="mp-amount">Amount paid</Label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft">
                {currency === "INR" ? "₹" : currency === "USD" ? "$" : currency === "EUR" ? "€" : "£"}
              </span>
              <Input
                id="mp-amount"
                type="number"
                step="0.01"
                min="0"
                value={amount}
                onChange={(e) => onAmountChange(e.target.value)}
                className="pl-7"
                autoFocus
                required
              />
            </div>
            {valid && extraMajor > 0 && (
              <p className="mt-1 text-xs text-primary-700">
                + {formatMoney(majorToMinor(extraMajor, currency), currency)} extra
                (will shorten your loan)
              </p>
            )}
            {isPartial && (
              <p className="mt-1 text-xs text-warning">
                Partial payment — this month will still be marked paid.
              </p>
            )}
          </div>
          <div>
            <Label htmlFor="mp-date">Payment date</Label>
            <Input
              id="mp-date"
              type="date"
              value={date}
              onChange={(e) => onDateChange(e.target.value)}
            />
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-danger/30 bg-danger/5 p-3 text-xs text-danger"
          >
            <p className="font-semibold">Could not save payment</p>
            <p className="mt-1 text-danger/90">{error}</p>
            <p className="mt-2 text-ink-soft">
              If you see &ldquo;column does not exist&rdquo;, the
              <code className="mx-1 rounded bg-danger/10 px-1 py-0.5 font-mono text-[10px]">supabase/migration-emi-tracking.sql</code>
              migration hasn&apos;t been applied yet. Run it in the Supabase SQL Editor and try again.
            </p>
          </div>
        )}

        <div className="mt-5 flex items-center justify-end gap-2">
          <Button variant="ghost" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={onConfirm} disabled={!valid || busy}>
            {busy ? (
              <span className="h-4 w-4 animate-spin-slow rounded-full border-2 border-white/40 border-t-white" />
            ) : (
              <Check className="h-4 w-4" />
            )}
            {busy ? "Saving…" : "Confirm payment"}
          </Button>
        </div>
      </div>
    </div>
  );
}
