"use client";
import { useEffect, useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import { useCurrency } from "@/components/layout/CurrencyProvider";
import { Button, Input, Label, Select, Badge } from "@/components/ui/Primitives";
import { useTransactions, useBudgets, useLoans } from "@/hooks/useData";
import { DEFAULT_CATEGORIES, getCategory } from "@/lib/categories";
import { formatAmount, formatMoney, majorToMinor } from "@/lib/money";
import { liftTransactions, monthBounds } from "@/lib/analytics";
import { Landmark, Sparkles, Plus } from "lucide-react";
import clsx from "clsx";

export function TransactionForm({ onSaved }: { onSaved?: () => void }) {
  const { currency } = useCurrency();
  const tx = useTransactions();
  const budgets = useBudgets();
  // We don't write to loans from this form, but we need a name lookup
  // so the live preview can show "Linked to: {loanName} EMI" when the
  // user opens a transaction that was created from a loan schedule.
  const loans = useLoans();
  const [type, setType] = useState<"expense" | "income">("expense");
  const [amount, setAmount] = useState<string>("");
  const [categoryId, setCategoryId] = useState<string>(DEFAULT_CATEGORIES[4].id); // food
  const [date, setDate] = useState<string>(format(new Date(), "yyyy-MM-dd"));
  const [note, setNote] = useState<string>("");

  const visibleCategories = useMemo(
    () => DEFAULT_CATEGORIES.filter((c) => c.type === type),
    [type]
  );

  // Reset category if it's the wrong type after toggle.
  useEffect(() => {
    const cat = getCategory(categoryId);
    if (cat && cat.type !== type) {
      setCategoryId(visibleCategories[0]?.id ?? "");
    }
  }, [type, categoryId, visibleCategories]);

  const amountMinor = amount ? majorToMinor(Number(amount), currency) : 0;

  // Live preview: if you save this transaction, the category's running total
  // for this month updates here. If a budget exists, show how much of it would
  // be used including the new amount — that's the "smart" feel.
  const cat = getCategory(categoryId);
  // Stable "now" anchor + pre-computed month bounds, so the per-tx
  // month check is a single integer comparison against `dateMs`. The
  // previous version called `inMonth(t, new Date())` on every tx, which
  // re-ran `startOfMonth`/`endOfMonth` once per row and (in conjunction
  // with `parseISO`) added up to noticeable lag while typing the form.
  const [ref] = useState(() => new Date());
  const monthTotal = useMemo(() => {
    const { startMs, endMs } = monthBounds(ref);
    const rows = liftTransactions(tx.data);
    let s = 0;
    for (const t of rows) {
      if (t.type !== type) continue;
      if (t.categoryId !== categoryId) continue;
      if (t.dateMs < startMs || t.dateMs > endMs) continue;
      s += t.amount;
    }
    return s;
  }, [tx.data, type, categoryId, ref]);

  const budget = budgets.data.find((b) => b.categoryId === categoryId);
  const projected = monthTotal + amountMinor;
  const projectedPct = budget ? Math.round((projected / budget.monthly) * 100) : null;
  const overBudget = budget ? projected > budget.monthly : false;

  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!amountMinor || !categoryId) return;
    setSaving(true);
    // tx.add is now optimistic — it updates local state instantly and
    // syncs the repo write in the background. So we can reset the form
    // immediately and the user sees the new transaction at the top of
    // the table without a perceptible delay.
    tx.add({
      type,
      amount: amountMinor,
      categoryId,
      date,
      note: note || undefined,
    });
    setAmount("");
    setNote("");
    setSaving(false);
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1200);
    onSaved?.();
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setType("expense")}
          className={clsx(
            "h-10 rounded-xl border text-sm font-medium transition",
            type === "expense"
              ? "border-danger bg-red-50 text-danger dark:bg-danger-tint"
              : "border-primary-100 bg-surface text-ink-soft hover:bg-primary-50 dark:border-border"
          )}
        >
          Expense
        </button>
        <button
          type="button"
          onClick={() => setType("income")}
          className={clsx(
            "h-10 rounded-xl border text-sm font-medium transition",
            type === "income"
              ? "border-primary-500 bg-primary-50 text-primary-700 dark:bg-primary-tint dark:text-primary-300"
              : "border-primary-100 bg-surface text-ink-soft hover:bg-primary-50 dark:border-border"
          )}
        >
          Income
        </button>
      </div>

      <div>
        <Label htmlFor="amt">Amount</Label>
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft">
            {currency === "INR" ? "₹" : currency === "USD" ? "$" : currency === "EUR" ? "€" : "£"}
          </span>
          <Input
            id="amt"
            type="number"
            step="0.01"
            min="0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            className="pl-7"
            required
          />
        </div>
      </div>

      <div>
        <Label htmlFor="cat">Category</Label>
        <Select
          id="cat"
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
        >
          {visibleCategories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="date">Date</Label>
          <Input
            id="date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="note">Note (optional)</Label>
          <Input
            id="note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Lunch, Uber, salary…"
          />
        </div>
      </div>

      {amountMinor > 0 && cat && (
        <div className="rounded-xl border border-primary-100 bg-primary-50/50 p-3 text-sm dark:border-border dark:bg-primary-tint">
          <p className="flex items-center gap-1 text-primary-700 dark:text-primary-300">
            <Sparkles className="h-4 w-4" />
            <span className="font-medium">Live preview</span>
          </p>
          <p className="mt-1 text-ink-soft">
            Adding <span className="font-semibold text-ink">{formatAmount(Number(amount), currency)}</span> to{" "}
            <span className="font-medium text-ink">{cat.name}</span>.
          </p>
          <p className="text-ink-soft">
            This month: {formatMoney(monthTotal, currency, { compact: true })}{" "}
            →{" "}
            <span className={clsx("font-semibold", overBudget ? "text-danger" : "text-ink")}>
              {formatMoney(projected, currency, { compact: true })}
            </span>{" "}
            {budget && (
              <Badge tone={overBudget ? "danger" : projectedPct! > 80 ? "warn" : "success"}>
                {projectedPct}% of budget
              </Badge>
            )}
          </p>
          {categoryId === "emi" && loans.data.length > 0 && (
            <div className="mt-2 rounded-lg border border-primary-200 bg-surface-2/60 p-2 dark:border-border">
              <p className="flex items-center gap-1 text-xs text-ink-soft">
                <Landmark className="h-3 w-3" />
                Tip: to mark a specific loan&apos;s EMI as paid, use the
                <span className="mx-1 font-medium text-ink">EMI schedule</span>
                on the
                <a href="/loans" className="ml-1 font-medium text-primary-700 underline">
                  Loans
                </a>
                page — it auto-creates a linked transaction here with the
                right amount and date.
              </p>
            </div>
          )}
        </div>
      )}

      <Button type="submit" className="w-full" disabled={saving}>
        {justSaved ? (
          <>
            <Sparkles className="h-4 w-4" /> Added!
          </>
        ) : saving ? (
          <>
            <span className="h-4 w-4 animate-spin-slow rounded-full border-2 border-white/40 border-t-white" />
            Adding…
          </>
        ) : (
          <>
            <Plus className="h-4 w-4" /> Add transaction
          </>
        )}
      </Button>
    </form>
  );
}
