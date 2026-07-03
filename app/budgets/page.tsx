"use client";
import { useMemo, useState } from "react";
import { Save } from "lucide-react";
import { Card, Input, Label, Button, ProgressBar, Badge } from "@/components/ui/Primitives";
import { useBudgets, useTransactions } from "@/hooks/useData";
import { useCurrency } from "@/components/layout/CurrencyProvider";
import { DEFAULT_CATEGORIES } from "@/lib/categories";
import { formatMoney, majorToMinor } from "@/lib/money";
import { liftTransactions, monthBounds } from "@/lib/analytics";

export default function BudgetsPage() {
  const { currency } = useCurrency();
  const tx = useTransactions();
  const budgets = useBudgets();
  const [draft, setDraft] = useState<Record<string, string>>({});

  const expenseCats = DEFAULT_CATEGORIES.filter((c) => c.type === "expense");

  // Stable "now" anchor so the month bounds + spentByCat are computed
  // once per tx.data change, not on every render. Same pattern as
  // dashboard / insights — calling `new Date()` inline was re-doing
  // the whole per-tx walk on every keystroke in the limit input.
  const [ref] = useState(() => new Date());
  const month = useMemo(() => monthBounds(ref), [ref]);

  const spentByCat = useMemo(() => {
    const map = new Map<string, number>();
    // Lift once and reuse the pre-parsed `dateMs` for the bound check
    // — avoids `parseISO` per tx in the loop. The previous version
    // also called `startOfMonth`/`endOfMonth` on every tx via
    // `inMonth(t, new Date())`.
    const rows = liftTransactions(tx.data);
    const { startMs, endMs } = month;
    for (const t of rows) {
      if (t.type !== "expense") continue;
      if (t.dateMs < startMs || t.dateMs > endMs) continue;
      map.set(t.categoryId, (map.get(t.categoryId) ?? 0) + t.amount);
    }
    return map;
  }, [tx.data, month]);

  // categoryId → Budget lookup built once per budgets change. Replaces
  // the O(n²) `budgets.data.find` inside `expenseCats.map`.
  const budgetByCat = useMemo(() => {
    const m = new Map<string, number>();
    for (const b of budgets.data) m.set(b.categoryId, b.monthly);
    return m;
  }, [budgets.data]);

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
        <h1 className="font-display text-3xl font-semibold tracking-tight text-ink">Budgets</h1>
        <p className="text-sm text-ink-soft">
          Set a monthly limit per category. The bars turn red when you go over.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 stagger">
        <div className="animate-enter" style={{ ["--i" as string]: 0 } as React.CSSProperties}>
          <Card tone="elevated" interactive>
            <p className="text-xs uppercase tracking-wide text-ink-soft">Total budgeted</p>
            <p className="font-display mt-1 text-3xl font-semibold tracking-tight tabular-nums text-ink">
              {formatMoney(totalBudget, currency, { compact: true })}
            </p>
          </Card>
        </div>
        <div className="animate-enter" style={{ ["--i" as string]: 1 } as React.CSSProperties}>
          <Card tone="elevated" interactive>
            <p className="text-xs uppercase tracking-wide text-ink-soft">Spent this month</p>
            <p className="font-display mt-1 text-3xl font-semibold tracking-tight tabular-nums text-danger">
              {formatMoney(totalSpent, currency, { compact: true })}
            </p>
          </Card>
        </div>
        <div className="animate-enter" style={{ ["--i" as string]: 2 } as React.CSSProperties}>
          <Card tone="elevated" interactive>
            <p className="text-xs uppercase tracking-wide text-ink-soft">Remaining</p>
            <p
              className={`font-display mt-1 text-3xl font-semibold tracking-tight tabular-nums ${
                totalBudget - totalSpent < 0 ? "text-danger" : "text-primary-700 dark:text-primary-300"
              }`}
            >
              {formatMoney(totalBudget - totalSpent, currency, { compact: true })}
            </p>
          </Card>
        </div>
      </div>

      <Card title="Category budgets" className="animate-enter">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 stagger">
          {expenseCats.map((c, i) => {
            const budgeted = budgetByCat.get(c.id) ?? 0;
            const spent = spentByCat.get(c.id) ?? 0;
            const pct = budgeted > 0 ? (spent / budgeted) * 100 : 0;
            const remaining = budgeted - spent;
            const draftVal = draft[c.id] ?? (budgeted > 0 ? (budgeted / 100).toString() : "");
            return (
              <div
                key={c.id}
                className="animate-enter rounded-2xl border border-border bg-surface p-4 shadow-card transition-shadow duration-300 ease-out-expo hover:shadow-card-hover"
                style={{ ["--i" as string]: i } as React.CSSProperties}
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
                    loading={savingId === c.id}
                  >
                    <Save className="h-4 w-4" />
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
