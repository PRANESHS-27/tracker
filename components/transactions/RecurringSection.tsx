"use client";
import { useMemo, useState } from "react";
import { addMonths, format, parseISO } from "date-fns";
import {
  Calendar,
  Pencil,
  Plus,
  Power,
  Repeat,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import clsx from "clsx";
import { Badge, Button, Card, Input, Label, Select } from "@/components/ui/Primitives";
import { useCurrency } from "@/components/layout/CurrencyProvider";
import { useRecurringRules } from "@/hooks/useData";
import { DEFAULT_CATEGORIES, getCategory } from "@/lib/categories";
import { formatAmount, formatMoney, majorToMinor, minorToMajor } from "@/lib/money";
import { dayInMonth, nextOccurrence } from "@/lib/recurring";
import type { RecurringRule } from "@/types";

type FormState = {
  name: string;
  type: "expense" | "income";
  amount: string;
  categoryId: string;
  account: "" | "cash" | "card" | "bank" | "wallet";
  note: string;
  dayOfMonth: string;
  startDate: string;
  endDate: string;
  active: boolean;
};

const emptyForm: FormState = {
  name: "",
  type: "expense",
  amount: "",
  categoryId: DEFAULT_CATEGORIES.find((c) => c.type === "expense")!.id,
  account: "",
  note: "",
  dayOfMonth: "1",
  startDate: format(new Date(), "yyyy-MM-dd"),
  endDate: "",
  active: true,
};

function ruleToForm(r: RecurringRule): FormState {
  return {
    name: r.name,
    type: r.type,
    amount: minorToMajor(r.amount, "INR").toString(), // form always edits in major units, INR-decimal; the per-user currency label is rendered separately
    categoryId: r.categoryId,
    account: (r.account ?? "") as FormState["account"],
    note: r.note ?? "",
    dayOfMonth: String(r.dayOfMonth),
    startDate: r.startDate,
    endDate: r.endDate ?? "",
    active: r.active,
  };
}

export function RecurringSection() {
  const { currency } = useCurrency();
  const rules = useRecurringRules();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [error, setError] = useState<string | null>(null);

  const visibleCategories = useMemo(
    () => DEFAULT_CATEGORIES.filter((c) => c.type === form.type),
    [form.type]
  );

  const startEditing = (r: RecurringRule) => {
    setEditingId(r.id);
    setCreating(false);
    setForm(ruleToForm(r));
    setError(null);
  };

  const startCreating = () => {
    setEditingId(null);
    setCreating(true);
    setForm({
      ...emptyForm,
      type: "expense",
      categoryId: DEFAULT_CATEGORIES.find((c) => c.type === "expense")!.id,
    });
    setError(null);
  };

  const cancel = () => {
    setEditingId(null);
    setCreating(false);
    setForm(emptyForm);
    setError(null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const amountMajor = Number(form.amount);
    if (!form.name.trim()) return setError("Please give the rule a name.");
    if (!Number.isFinite(amountMajor) || amountMajor <= 0) {
      return setError("Enter an amount greater than zero.");
    }
    const dom = Math.max(1, Math.min(31, Number(form.dayOfMonth) || 1));
    if (!form.startDate) return setError("Pick a start date.");

    const payload: Omit<RecurringRule, "id"> = {
      name: form.name.trim(),
      type: form.type,
      amount: majorToMinor(amountMajor, currency),
      categoryId: form.categoryId,
      account: form.account || undefined,
      note: form.note.trim() || undefined,
      frequency: "monthly",
      dayOfMonth: dom,
      startDate: form.startDate,
      endDate: form.endDate || undefined,
      active: form.active,
    };

    if (editingId) {
      rules.update(editingId, payload);
      cancel();
    } else {
      const result = await rules.add(payload);
      if (result.ok) {
        cancel();
      } else {
        setError(result.error ?? "Failed to save rule.");
      }
    }
  };

  const remove = (r: RecurringRule) => {
    if (typeof window !== "undefined" && !window.confirm(`Delete the rule "${r.name}"? Past transactions are kept.`)) {
      return;
    }
    rules.remove(r.id);
    if (editingId === r.id) cancel();
  };

  const toggleActive = (r: RecurringRule) => {
    rules.update(r.id, { active: !r.active });
  };

  const showForm = creating || editingId !== null;

  return (
    <Card
      tone="elevated"
      title={
        <span className="flex items-center gap-2 font-display tracking-tight">
          <Repeat className="h-4 w-4 text-primary-600" />
          Recurring rules
        </span>
      }
      action={
        !showForm ? (
          <Button size="sm" variant="outline" onClick={startCreating}>
            <Plus className="h-4 w-4" /> Add rule
          </Button>
        ) : (
          <Button size="sm" variant="ghost" onClick={cancel}>
            <X className="h-4 w-4" /> Close
          </Button>
        )
      }
    >
      <p className="mb-4 text-sm text-ink-soft">
        Set it once, and Mintly adds the transaction for you every month — like salary,
        rent, or that subscription you keep forgetting to log.
      </p>

      {showForm && (
        <form
          onSubmit={submit}
          className="mb-5 grid grid-cols-1 gap-3 rounded-xl border border-primary-100 bg-bg-soft p-4 sm:grid-cols-2"
        >
          <div className="col-span-1 sm:col-span-2 flex gap-2">
            <button
              type="button"
              onClick={() => setForm((f) => ({ ...f, type: "expense" }))}
              className={clsx(
                "h-9 flex-1 rounded-lg border text-sm font-medium transition",
                form.type === "expense"
                  ? "border-danger bg-red-50 text-danger dark:bg-danger-tint"
                  : "border-primary-100 bg-surface text-ink-soft hover:bg-primary-50 dark:border-border"
              )}
            >
              Expense
            </button>
            <button
              type="button"
              onClick={() =>
                setForm((f) => ({
                  ...f,
                  type: "income",
                  categoryId: DEFAULT_CATEGORIES.find((c) => c.type === "income")!.id,
                }))
              }
              className={clsx(
                "h-9 flex-1 rounded-lg border text-sm font-medium transition",
                form.type === "income"
                  ? "border-primary-500 bg-primary-50 text-primary-700 dark:bg-primary-tint dark:text-primary-300"
                  : "border-primary-100 bg-surface text-ink-soft hover:bg-primary-50 dark:border-border"
              )}
            >
              Income
            </button>
          </div>

          <div className="col-span-1 sm:col-span-2">
            <Label htmlFor="rr-name">Name</Label>
            <Input
              id="rr-name"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Netflix, Rent, Salary…"
              required
            />
          </div>

          <div>
            <Label htmlFor="rr-amt">Amount</Label>
            <Input
              id="rr-amt"
              type="number"
              step="0.01"
              min="0"
              value={form.amount}
              onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
              placeholder="0.00"
              required
            />
          </div>

          <div>
            <Label htmlFor="rr-cat">Category</Label>
            <Select
              id="rr-cat"
              value={form.categoryId}
              onChange={(e) => setForm((f) => ({ ...f, categoryId: e.target.value }))}
            >
              {visibleCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <Label htmlFor="rr-dom">Day of month (1-31)</Label>
            <Input
              id="rr-dom"
              type="number"
              min={1}
              max={31}
              value={form.dayOfMonth}
              onChange={(e) => setForm((f) => ({ ...f, dayOfMonth: e.target.value }))}
              required
            />
            <p className="mt-1 text-xs text-ink-soft">
              For shorter months (e.g. Feb), day 31 falls on the last day of the month.
            </p>
          </div>

          <div>
            <Label htmlFor="rr-acc">Account (optional)</Label>
            <Select
              id="rr-acc"
              value={form.account}
              onChange={(e) =>
                setForm((f) => ({ ...f, account: e.target.value as FormState["account"] }))
              }
            >
              <option value="">—</option>
              <option value="cash">Cash</option>
              <option value="card">Card</option>
              <option value="bank">Bank</option>
              <option value="wallet">Wallet</option>
            </Select>
          </div>

          <div>
            <Label htmlFor="rr-start">Start date</Label>
            <Input
              id="rr-start"
              type="date"
              value={form.startDate}
              onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
              required
            />
          </div>

          <div>
            <Label htmlFor="rr-end">End date (optional)</Label>
            <Input
              id="rr-end"
              type="date"
              value={form.endDate}
              onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))}
            />
          </div>

          <div className="col-span-1 sm:col-span-2">
            <Label htmlFor="rr-note">Note (optional)</Label>
            <Input
              id="rr-note"
              value={form.note}
              onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
              placeholder="What's this rule for?"
            />
          </div>

          <label className="col-span-1 sm:col-span-2 flex cursor-pointer items-center gap-2 text-sm text-ink-soft">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
              className="h-4 w-4 rounded border-primary-200 text-primary-600 focus:ring-primary-300"
            />
            Active
          </label>

          {error && (
            <p className="col-span-1 sm:col-span-2 text-sm text-danger">{error}</p>
          )}

          <div className="col-span-1 sm:col-span-2 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={cancel}>
              Cancel
            </Button>
            <Button type="submit">
              <Sparkles className="h-4 w-4" /> {editingId ? "Save changes" : "Add rule"}
            </Button>
          </div>
        </form>
      )}

      {rules.data.length === 0 ? (
        <div className="rounded-xl border border-dashed border-primary-200 bg-bg-soft px-4 py-8 text-center text-sm text-ink-soft">
          No recurring rules yet. Add your first to stop typing the same salary,
          rent, or subscription every month.
        </div>
      ) : (
        <ul className="divide-y divide-primary-100 stagger">
          {rules.data.map((r) => {
            const cat = getCategory(r.categoryId);
            const next = nextOccurrence(
              r,
              r.lastRunDate ? addMonths(parseISO(r.lastRunDate), 1) : parseISO(r.startDate)
            );
            const dom = r.dayOfMonth;
            return (
              <li
                key={r.id}
                className="animate-enter flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                style={{ ["--i" as string]: 0 } as React.CSSProperties}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate font-medium text-ink">{r.name}</p>
                    <Badge tone={r.type === "income" ? "success" : "default"}>
                      {r.type}
                    </Badge>
                    {cat && (
                      <Badge tone="primary">
                        <span
                          aria-hidden
                          className="h-2 w-2 rounded-full"
                          style={{ background: cat.color }}
                        />
                        {cat.name}
                      </Badge>
                    )}
                    {!r.active && <Badge tone="warn">Paused</Badge>}
                  </div>
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-soft">
                    <span className="font-semibold tabular-nums text-ink">
                      {formatAmount(minorToMajor(r.amount, currency), currency)}
                    </span>
                    <span className="flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      Day {dom} of every month
                    </span>
                    <span>
                      Since {format(parseISO(r.startDate), "MMM d, yyyy")}
                    </span>
                    {r.lastRunDate && (
                      <span>
                        Last: {format(parseISO(r.lastRunDate), "MMM d, yyyy")}
                      </span>
                    )}
                    {next && (
                      <span>
                        Next: {format(next, "MMM d, yyyy")} ({formatMoney(r.amount, currency, { compact: true })})
                      </span>
                    )}
                    {r.note && (
                      <span className="truncate italic">&ldquo;{r.note}&rdquo;</span>
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => toggleActive(r)}
                    aria-label={r.active ? "Pause rule" : "Resume rule"}
                    title={r.active ? "Pause rule" : "Resume rule"}
                  >
                    <Power
                      className={clsx("h-4 w-4", r.active ? "text-primary-600" : "text-ink-soft")}
                    />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => startEditing(r)}
                    aria-label="Edit rule"
                    title="Edit"
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => remove(r)}
                    aria-label="Delete rule"
                    title="Delete"
                  >
                    <Trash2 className="h-4 w-4 text-danger" />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
