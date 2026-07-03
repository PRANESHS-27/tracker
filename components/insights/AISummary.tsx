"use client";
import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Lightbulb,
  RefreshCcw,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { Badge, Button, Card } from "@/components/ui/Primitives";
import { getCategory } from "@/lib/categories";
import { formatMoney, minorToMajor } from "@/lib/money";
import { format, parseISO, startOfMonth, endOfMonth, subMonths } from "date-fns";
import type { Budget, CurrencyCode, Transaction } from "@/types";

/* ---------------------------------------------------------------------------
 * AISummary — rich, card-based monthly summary
 * ---------------------------------------------------------------------------
 * The Groq API returns a STRICT JSON object (see app/api/insights/route.ts):
 *   { headline, emoji, vibe: "good"|"watch"|"warn",
 *     observations: [{emoji, text}],
 *     tips:        [{emoji, text}],
 *     takeaway:    string }
 *
 * On top of that, this component computes deterministic stats from the
 * same data the LLM sees (income / spending / savings rate, top
 * categories, budget overruns). That way the page still looks good when:
 *   - the API is rate-limited / down / not configured (we render the
 *     deterministic stats and a clear "AI not configured" notice)
 *   - the user wants to scan the numbers before reading the prose.
 *
 * The local bar chart is a hand-rolled SVG, not recharts — it stays
 * sharp at any size, no theme-tweaking needed, and matches the rest of
 * the app's flat aesthetic.
 * ---------------------------------------------------------------------------
 */

type AISummaryPayload = {
  headline: string;
  emoji: string;
  vibe: "good" | "watch" | "warn";
  observations: { emoji: string; text: string }[];
  tips: { emoji: string; text: string }[];
  takeaway: string;
};

type ApiResponse =
  | { summary: AISummaryPayload; cached: boolean }
  | { error: string };

type TopCategory = {
  categoryId: string;
  name: string;
  color: string;
  icon: string;
  amount: number; // minor units
};

type BudgetStatus = {
  categoryId: string;
  name: string;
  color: string;
  budget: number; // minor units
  spent: number;  // minor units
  pct: number;    // 0..N (can exceed 100)
  over: boolean;
};

const VIBE_META: Record<AISummaryPayload["vibe"], { label: string; tone: "success" | "warn" | "danger"; icon: React.ReactNode }> = {
  good: { label: "On track", tone: "success", icon: <TrendingUp className="h-3.5 w-3.5" /> },
  watch: { label: "Keep an eye", tone: "warn", icon: <TrendingDown className="h-3.5 w-3.5" /> },
  warn: { label: "Over budget", tone: "danger", icon: <AlertTriangle className="h-3.5 w-3.5" /> },
};

export function AISummary({
  transactions,
  budgets,
  currency,
}: {
  transactions: Transaction[];
  budgets: Budget[];
  currency: CurrencyCode;
}) {
  const [summary, setSummary] = useState<AISummaryPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cached, setCached] = useState<boolean>(false);

  const month = format(new Date(), "yyyy-MM");

  // Deterministic stats from the same data the LLM sees. We keep this
  // in the UI so the cards are meaningful even when the API hasn't
  // returned yet, and so they stay correct if the LLM hallucinated.
  const stats = useMemo(() => {
    const ref = new Date();
    const start = startOfMonth(ref);
    const end = endOfMonth(ref);
    const prevStart = startOfMonth(subMonths(ref, 1));
    const prevEnd = endOfMonth(subMonths(ref, 1));
    const inRange = (d: string, lo: Date, hi: Date) => {
      const x = parseISO(d);
      return x >= lo && x <= hi;
    };
    let income = 0, expense = 0;
    let prevIncome = 0, prevExpense = 0;
    const byCat = new Map<string, number>();
    for (const t of transactions) {
      if (!inRange(t.date, start, end)) continue;
      if (t.type === "income") income += t.amount;
      else {
        expense += t.amount;
        byCat.set(t.categoryId, (byCat.get(t.categoryId) ?? 0) + t.amount);
      }
    }
    for (const t of transactions) {
      if (!inRange(t.date, prevStart, prevEnd)) continue;
      if (t.type === "income") prevIncome += t.amount;
      else prevExpense += t.amount;
    }
    const net = income - expense;
    const savingsRate = income > 0 ? Math.round((net / income) * 100) : 0;

    // Top 3 expense categories for the bar chart
    const topCats: TopCategory[] = Array.from(byCat.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([id, amount]) => {
        const c = getCategory(id);
        return {
          categoryId: id,
          name: c?.name ?? id,
          color: c?.color ?? "#999",
          icon: c?.icon ?? "Circle",
          amount,
        };
      });

    // Budget status — match each budget to the spent amount this month
    const budgetStatus: BudgetStatus[] = budgets.map((b) => {
      const spent = byCat.get(b.categoryId) ?? 0;
      const c = getCategory(b.categoryId);
      const pct = b.monthly > 0 ? (spent / b.monthly) * 100 : 0;
      return {
        categoryId: b.categoryId,
        name: c?.name ?? b.categoryId,
        color: c?.color ?? "#999",
        budget: b.monthly,
        spent,
        pct,
        over: pct > 100,
      };
    }).sort((a, b) => b.pct - a.pct);

    return {
      income, expense, net, savingsRate,
      topCats,
      budgetStatus,
      hasOverBudget: budgetStatus.some((b) => b.over),
      momExpenseDelta:
        prevExpense === 0
          ? (expense === 0 ? 0 : 100)
          : ((expense - prevExpense) / prevExpense) * 100,
    };
  }, [transactions, budgets]);

  const fetchSummary = async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await fetch("/api/insights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          month,
          currency,
          transactions: transactions.map((t) => ({
            date: t.date,
            type: t.type,
            amount: minorToMajor(t.amount, currency),
            categoryId: t.categoryId,
            note: t.note,
          })),
          budgets: budgets.map((b) => ({
            categoryId: b.categoryId,
            monthly: minorToMajor(b.monthly, currency),
          })),
        }),
      });
      const data = (await r.json()) as ApiResponse;
      if (!r.ok || "error" in data) {
        setError(("error" in data ? data.error : "Failed to fetch summary") as string);
        return;
      }
      setSummary(data.summary);
      setCached(data.cached);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Network error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (transactions.length === 0) return;
    void fetchSummary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, currency]);

  // What the user sees in the hero card. If the LLM is still loading or
  // the API isn't configured, fall back to a deterministic vibe so the
  // card still feels alive.
  const heroEmoji = summary?.emoji ?? vibeEmoji(stats);
  const heroVibe = summary?.vibe ?? vibeFromStats(stats);
  const heroHeadline = summary?.headline ?? deterministicHeadline(stats, month);

  return (
    <Card
      title={
        <span className="inline-flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary-600" /> AI summary for {format(new Date(), "MMMM yyyy")}
        </span>
      }
      action={
        <Button
          variant="ghost"
          size="sm"
          onClick={fetchSummary}
          disabled={loading || transactions.length === 0}
        >
          <RefreshCcw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      }
    >
      {transactions.length === 0 ? (
        <p className="py-2 text-sm text-ink-soft">
          Add a few transactions to see an AI-generated summary here.
        </p>
      ) : (
        <div className="space-y-5">
          {/* Hero — big emoji + headline + vibe badge */}
          <div className="relative overflow-hidden rounded-2xl border border-border bg-gradient-to-br from-primary-tint via-bg-soft to-danger-tint p-5">
            <div className="flex items-start gap-4">
              <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-surface text-3xl shadow-soft">
                <span aria-hidden>{loading && !summary ? "✨" : heroEmoji}</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={VIBE_META[heroVibe].tone}>
                    {VIBE_META[heroVibe].icon}
                    <span className="ml-1">{VIBE_META[heroVibe].label}</span>
                  </Badge>
                  {cached && (
                    <span className="text-[10px] uppercase tracking-wide text-ink-soft">
                      Cached
                    </span>
                  )}
                </div>
                <h3 className="font-display mt-1.5 text-xl font-semibold leading-snug tracking-tight text-ink">
                  {loading && !summary ? "Crunching the numbers…" : heroHeadline}
                </h3>
                {summary?.takeaway && !loading && (
                  <p className="mt-1 text-sm text-ink-soft">{summary.takeaway}</p>
                )}
              </div>
            </div>
          </div>

          {/* Stat chips — income / spending / savings rate */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <StatChip
              icon={<TrendingUp className="h-4 w-4" />}
              label="Income"
              value={formatMoney(stats.income, currency, { compact: true })}
              tone="income"
              hint={stats.income > 0 ? "this month" : "—"}
            />
            <StatChip
              icon={<TrendingDown className="h-4 w-4" />}
              label="Spending"
              value={formatMoney(stats.expense, currency, { compact: true })}
              tone="expense"
              hint={
                stats.momExpenseDelta === 0
                  ? "vs last mo"
                  : `${stats.momExpenseDelta > 0 ? "+" : ""}${stats.momExpenseDelta.toFixed(0)}% vs last mo`
              }
            />
            <StatChip
              icon={<Wallet className="h-4 w-4" />}
              label="Net"
              value={formatMoney(stats.net, currency, { compact: true })}
              tone={stats.net >= 0 ? "income" : "expense"}
              hint={stats.net >= 0 ? "in the green" : "in the red"}
            />
            <StatChip
              icon={<Sparkles className="h-4 w-4" />}
              label="Savings rate"
              value={`${stats.savingsRate}%`}
              tone={stats.savingsRate >= 20 ? "income" : stats.savingsRate >= 0 ? "default" : "expense"}
              hint={
                stats.income === 0
                  ? "no income yet"
                  : stats.savingsRate >= 20
                    ? "great pace"
                    : stats.savingsRate >= 0
                      ? "could be higher"
                      : "overspending"
              }
            />
          </div>

          {/* Top categories mini-chart */}
          {stats.topCats.length > 0 && (
            <div className="rounded-2xl border border-border bg-bg-soft p-4">
              <div className="mb-3 flex items-center justify-between">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
                  Top spending
                </h4>
                <span className="text-[10px] text-ink-soft">this month</span>
              </div>
              <TopCategoriesChart top={stats.topCats} currency={currency} />
            </div>
          )}

          {/* Observations + Tips grid */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <CardSection
              title="What stands out"
              icon={<Sparkles className="h-4 w-4 text-primary-600" />}
              loading={loading && !summary}
            >
              {summary && summary.observations.length > 0 ? (
                <ul className="space-y-2.5">
                  {summary.observations.map((o, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2.5 rounded-xl bg-surface px-3 py-2 text-sm shadow-soft"
                    >
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-primary-tint text-base">
                        {o.emoji || "•"}
                      </span>
                      <span className="text-ink">{o.text}</span>
                    </li>
                  ))}
                </ul>
              ) : loading ? (
                <SkeletonLines lines={3} />
              ) : (
                <p className="text-sm text-ink-soft">
                  Add a few more transactions and the AI will pick up on patterns.
                </p>
              )}
            </CardSection>

            <CardSection
              title="Try this"
              icon={<Lightbulb className="h-4 w-4 text-warning" />}
              loading={loading && !summary}
            >
              {summary && summary.tips.length > 0 ? (
                <ul className="space-y-2.5">
                  {summary.tips.map((t, i) => (
                    <li
                      key={i}
                      className="group flex items-start gap-2.5 rounded-xl border border-border bg-surface px-3 py-2 text-sm shadow-soft transition-all duration-200 ease-smooth hover:-translate-y-0.5 hover:border-primary-300 hover:shadow-card-hover"
                    >
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-warning-tint text-base">
                        {t.emoji || "💡"}
                      </span>
                      <span className="flex-1 text-ink">{t.text}</span>
                      <ArrowRight className="mt-1 h-3.5 w-3.5 shrink-0 text-ink-soft opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
                    </li>
                  ))}
                </ul>
              ) : loading ? (
                <SkeletonLines lines={2} />
              ) : (
                <p className="text-sm text-ink-soft">
                  Concrete tips will appear here once the AI has data to work with.
                </p>
              )}
            </CardSection>
          </div>

          {/* Budget progress + warning chip */}
          {stats.budgetStatus.length > 0 && (
            <div className="rounded-2xl border border-border bg-bg-soft p-4">
              <div className="mb-3 flex items-center justify-between">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
                  Budget health
                </h4>
                {stats.hasOverBudget && (
                  <Badge tone="danger">
                    <AlertTriangle className="h-3 w-3" />
                    <span>Over budget</span>
                  </Badge>
                )}
              </div>
              <ul className="space-y-3">
                {stats.budgetStatus.slice(0, 4).map((b) => (
                  <li key={b.categoryId} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-2 font-medium text-ink">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ background: b.color }}
                        />
                        {b.name}
                      </span>
                      <span className="tabular-nums text-ink-soft">
                        {formatMoney(b.spent, currency, { compact: true })} / {formatMoney(b.budget, currency, { compact: true })}
                      </span>
                    </div>
                    <BudgetBar pct={b.pct} over={b.over} />
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Error / not-configured notice — small print at the bottom */}
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-700 dark:bg-amber-900/30 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <div>
                <p className="font-medium">AI not configured</p>
                <p className="mt-0.5 text-amber-700/80 dark:text-amber-300/80">
                  The stats above are computed locally. Add{" "}
                  <code className="rounded bg-amber-100/60 px-1 dark:bg-amber-900/40">GROQ_API_KEY</code>{" "}
                  to <code className="rounded bg-amber-100/60 px-1 dark:bg-amber-900/40">.env.local</code>{" "}
                  and restart the dev server for AI insights.
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

/* ----------------------------- Subcomponents ----------------------------- */

function StatChip({
  icon, label, value, hint, tone = "default",
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint?: string;
  tone?: "default" | "income" | "expense";
}) {
  const toneClass =
    tone === "income"
      ? "text-primary-700 dark:text-primary-300"
      : tone === "expense"
        ? "text-danger"
        : "text-ink";
  const iconBg =
    tone === "income"
      ? "bg-primary-tint text-primary-600 dark:text-primary-300"
      : tone === "expense"
        ? "bg-danger-tint text-danger"
        : "bg-surface-2 text-ink-soft";
  return (
    <div className="rounded-2xl border border-border bg-bg-soft p-3 transition-all duration-200 ease-smooth hover:-translate-y-0.5 hover:shadow-soft">
      <div className="flex items-center gap-2">
        <span className={`grid h-7 w-7 place-items-center rounded-lg ${iconBg}`}>
          {icon}
        </span>
        <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-soft">
          {label}
        </p>
      </div>
      <p className={`mt-1.5 text-lg font-semibold tabular-nums ${toneClass}`}>
        {value}
      </p>
      {hint && <p className="mt-0.5 text-[10px] text-ink-soft">{hint}</p>}
    </div>
  );
}

function TopCategoriesChart({
  top, currency,
}: {
  top: TopCategory[];
  currency: CurrencyCode;
}) {
  const max = Math.max(1, ...top.map((c) => c.amount));
  return (
    <ul className="space-y-3">
      {top.map((c, i) => {
        const pct = (c.amount / max) * 100;
        return (
          <li key={c.categoryId} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-2 font-medium text-ink">
                <span
                  className="grid h-5 w-5 place-items-center rounded-md text-[10px] font-bold text-white"
                  style={{ background: c.color }}
                >
                  {i + 1}
                </span>
                {c.name}
              </span>
              <span className="font-semibold tabular-nums text-ink">
                {formatMoney(c.amount, currency, { compact: true })}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-surface-2">
              <div
                className="h-full rounded-full transition-all duration-700 ease-smooth"
                style={{
                  width: `${Math.max(4, pct)}%`,
                  background: `linear-gradient(90deg, ${c.color}cc, ${c.color})`,
                }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function BudgetBar({ pct, over }: { pct: number; over: boolean }) {
  const clamped = Math.min(140, Math.max(0, pct));
  const fillPct = Math.min(100, clamped);
  const overPct = Math.max(0, clamped - 100);
  return (
    <div className="relative h-2 w-full overflow-hidden rounded-full bg-surface-2">
      <div
        className={`h-full transition-all duration-700 ease-smooth ${
          over ? "bg-danger" : pct >= 85 ? "bg-warning" : "bg-primary-500"
        }`}
        style={{ width: `${fillPct}%` }}
      />
      {over && overPct > 0 && (
        <div
          aria-hidden
          className="absolute right-0 top-0 h-full bg-danger/60"
          style={{ width: `${(overPct / 40) * 100}%`, maxWidth: "40%" }}
        />
      )}
    </div>
  );
}

function CardSection({
  title, icon, loading, children,
}: {
  title: string;
  icon: React.ReactNode;
  loading?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-border bg-bg-soft p-4">
      <div className="mb-3 flex items-center gap-2">
        {icon}
        <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
          {title}
        </h4>
      </div>
      {loading ? <SkeletonLines lines={3} /> : children}
    </div>
  );
}

function SkeletonLines({ lines = 3 }: { lines?: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: lines }).map((_, i) => (
        <div
          key={i}
          className="h-4 rounded bg-surface-2 skeleton"
          style={{ width: `${85 - i * 12}%` }}
        />
      ))}
    </div>
  );
}

/* ----------------------- Deterministic fallbacks ----------------------- */
// Used when the LLM hasn't returned yet (or isn't configured) so the hero
// card still feels alive. The math matches the API prompt's vibe rule.

type FallbackStats = {
  income: number;
  expense: number;
  net: number;
  savingsRate: number;
  hasOverBudget: boolean;
  topCats: TopCategory[];
  budgetStatus: BudgetStatus[];
};

function vibeEmoji(s: FallbackStats): string {
  const v = vibeFromStats(s);
  return v === "good" ? "🌟" : v === "warn" ? "⚠️" : "👀";
}

function vibeFromStats(s: FallbackStats): AISummaryPayload["vibe"] {
  if (s.budgetStatus.some((b) => b.pct > 120)) return "warn";
  if (s.income > 0 && s.net / s.income > 0.2) return "good";
  return "watch";
}

function deterministicHeadline(
  s: { income: number; expense: number; net: number; savingsRate: number; hasOverBudget: boolean; topCats: TopCategory[] },
  month: string
): string {
  const monthName = format(parseISO(`${month}-01`), "MMMM");
  if (s.income === 0 && s.expense === 0) {
    return `No activity yet in ${monthName}`;
  }
  if (s.hasOverBudget) {
    const top = s.topCats[0]?.name ?? "a category";
    return `${monthName}: ${top} is pushing past its budget`;
  }
  if (s.savingsRate >= 20) {
    return `${monthName}: ${s.savingsRate}% saved — solid month`;
  }
  if (s.net < 0) {
    return `${monthName}: spending more than you're earning`;
  }
  return `${monthName} at a glance`;
}
