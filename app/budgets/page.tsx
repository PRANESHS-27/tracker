"use client";
import { useMemo, useState } from "react";
import { Save } from "lucide-react";
import { Card, Input, Label, Button, ProgressBar, Badge } from "@/components/ui/Primitives";
import { useBudgets, useTransactions } from "@/hooks/useData";
import { useCurrency } from "@/components/layout/CurrencyProvider";
import { DEFAULT_CATEGORIES, getCategory } from "@/lib/categories";
import { formatMoney, majorToMinor } from "@/lib/money";
import { inMonth } from "@/lib/analytics";

export default function BudgetsPage() {
  const { currency } = useCurrency();
  const tx = useTransactions();
  const budgets = useBudgets();
  const [draft, setDraft] = useState<Record<string, string>>({});

  const expenseCats = DEFAULT_CATEGORIES.filter((c) => c.type === "expense");

  const spentByCat = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of tx.data) {
      if (t.type !== "expense") continue;
      if (!inMonth(t, new Date())) continue;
      map.set(t.categoryId, (map.get(t.categoryId) ?? 0) + t.amount);
    }
    return map;
  }, [tx.data]);

  const totalBudget = budgets.data.reduce((s, b) => s + b.monthly, 0);
  const totalSpent = Array.from(spentByCat.values()).reduce((s, v) => s + v, 0);

  const [savingId, setSavingId] = useState<string | null>(null);

  const save = (categoryId: string) => {
    const v = draft[categoryId];
    const num = Number(v);
    if (!isFinite(num) || num < 0) return;
    setSavingId(categoryId);
    // budgets.set is now optimistic — UI updates instantly; the save
    // spinner is just a brief "wait, the click registered" cue.
    budgets.set(categoryId, majorToMinor(num, currency));
    setDraft((d) => {
      const n = { ...d };
      delete n[categoryId];
      return n;
    });
    window.setTimeout(() => setSavingId((cur) => (cur === categoryId ? null : cur)), 400);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Budgets</h1>
        <p className="text-sm text-ink-soft">
          Set a monthly limit per category. The bars turn red when you go over.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card>
          <p className="text-xs uppercase tracking-wide text-ink-soft">Total budgeted</p>
          <p className="mt-1 text-2xl font-semibold text-ink">
            {formatMoney(totalBudget, currency, { compact: true })}
          </p>
        </Card>
        <Card>
          <p className="text-xs uppercase tracking-wide text-ink-soft">Spent this month</p>
          <p className="mt-1 text-2xl font-semibold text-danger">
            {formatMoney(totalSpent, currency, { compact: true })}
          </p>
        </Card>
        <Card>
          <p className="text-xs uppercase tracking-wide text-ink-soft">Remaining</p>
          <p
            className={`mt-1 text-2xl font-semibold ${
              totalBudget - totalSpent < 0 ? "text-danger" : "text-primary-700"
            }`}
          >
            {formatMoney(totalBudget - totalSpent, currency, { compact: true })}
          </p>
        </Card>
      </div>

      <Card title="Category budgets">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {expenseCats.map((c) => {
            const budget = budgets.data.find((b) => b.categoryId === c.id);
            const spent = spentByCat.get(c.id) ?? 0;
            const budgeted = budget?.monthly ?? 0;
            const pct = budgeted > 0 ? (spent / budgeted) * 100 : 0;
            const remaining = budgeted - spent;
            const draftVal = draft[c.id] ?? (budget ? (budgeted / 100).toString() : "");
            return (
              <div
                key={c.id}
                className="rounded-2xl border border-primary-100 bg-surface p-4 dark:border-border"
              >
                <div className="flex items-center gap-3">
                  <span
                    className="h-10 w-10 rounded-xl"
                    style={{ background: c.color + "22" }}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-ink">{c.name}</p>
                    <p className="text-xs text-ink-soft">
                      {budgeted > 0
                        ? `${formatMoney(spent, currency, { compact: true })} of ${formatMoney(budgeted, currency, { compact: true })}`
                        : "No budget set"}
                    </p>
                  </div>
                  {budgeted > 0 && (
                    <Badge tone={pct >= 100 ? "danger" : pct >= 85 ? "warn" : "success"}>
                      {Math.round(pct)}%
                    </Badge>
                  )}
                </div>
                {budgeted > 0 && (
                  <div className="mt-3">
                    <ProgressBar value={spent} max={budgeted} />
                    <p className="mt-1 text-xs text-ink-soft">
                      {remaining >= 0
                        ? `${formatMoney(remaining, currency, { compact: true })} left`
                        : `${formatMoney(-remaining, currency, { compact: true })} over budget`}
                    </p>
                  </div>
                )}
                <div className="mt-3 flex items-end gap-2">
                  <div className="flex-1">
                    <Label htmlFor={`b-${c.id}`}>Monthly limit</Label>
                    <Input
                      id={`b-${c.id}`}
                      type="number"
                      step="0.01"
                      min="0"
                      value={draftVal}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, [c.id]: e.target.value }))
                      }
                      placeholder="0.00"
                    />
                  </div>
                  <Button
                    onClick={() => save(c.id)}
                    size="sm"
                    disabled={savingId === c.id}
                  >
                    {savingId === c.id ? (
                      <span className="h-4 w-4 animate-spin-slow rounded-full border-2 border-primary-300 border-t-primary-700" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    {savingId === c.id ? "Saving…" : "Save"}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
