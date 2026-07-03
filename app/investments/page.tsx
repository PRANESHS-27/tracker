"use client";
import { useMemo, useState } from "react";
import { Plus, Trash2, TrendingUp } from "lucide-react";
import { Badge, Button, Card, Input, Label, Select } from "@/components/ui/Primitives";
import { useCurrency } from "@/components/layout/CurrencyProvider";
import { useInvestments } from "@/hooks/useData";
import { formatMoney, majorToMinor } from "@/lib/money";
import { investmentProjection, planSummary } from "@/lib/investments";
import { InvestmentGrowth } from "@/components/charts/InvestmentGrowth";
import type { InvestmentPlan } from "@/types";

export default function InvestmentsPage() {
  const { currency } = useCurrency();
  const inv = useInvestments();
  const [mode, setMode] = useState<"sip" | "lumpsum">("sip");
  const [name, setName] = useState("My SIP");
  const [monthly, setMonthly] = useState("5000");
  const [initial, setInitial] = useState("100000");
  const [rate, setRate] = useState("12");
  const [years, setYears] = useState("15");
  const [stepUp, setStepUp] = useState("10");
  const [inflation, setInflation] = useState("6");

  // Live preview for the form.
  const preview: InvestmentPlan = useMemo(
    () => ({
      id: "preview",
      name,
      mode,
      monthly: mode === "sip" ? majorToMinor(Number(monthly) || 0, currency) : undefined,
      initial: mode === "lumpsum" ? majorToMinor(Number(initial) || 0, currency) : undefined,
      annualRate: Number(rate) || 0,
      years: Math.max(1, Math.floor(Number(years) || 1)),
      stepUpPct: mode === "sip" ? Number(stepUp) || 0 : undefined,
      inflationPct: Number(inflation) || 0,
    }),
    [mode, monthly, initial, rate, years, stepUp, inflation, currency, name]
  );
  const previewSummary = useMemo(() => planSummary(preview), [preview]);
  const previewProjection = useMemo(() => investmentProjection(preview), [preview]);

  // Pre-compute summary + projection per saved plan once per
  // `inv.data` change. The list re-renders on every form keystroke
  // (parent state), so the previous in-render `.map` was recomputing
  // every plan's compound growth curve on each typed character. With
  // a stable reference cached here, only the live preview re-renders
  // while typing, and the saved list is O(plans) once.
  const planViews = useMemo(
    () => inv.data.map((p) => ({ plan: p, summary: planSummary(p), projection: investmentProjection(p) })),
    [inv.data]
  );

  const [adding, setAdding] = useState(false);

  const add = () => {
    setAdding(true);
    if (mode === "sip") {
      inv.add({
        name,
        mode,
        monthly: majorToMinor(Number(monthly) || 0, currency),
        annualRate: Number(rate) || 0,
        years: Math.max(1, Math.floor(Number(years) || 1)),
        stepUpPct: Number(stepUp) || 0,
        inflationPct: Number(inflation) || 0,
      });
    } else {
      inv.add({
        name,
        mode,
        initial: majorToMinor(Number(initial) || 0, currency),
        annualRate: Number(rate) || 0,
        years: Math.max(1, Math.floor(Number(years) || 1)),
        inflationPct: Number(inflation) || 0,
      });
    }
    window.setTimeout(() => setAdding(false), 400);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-ink">Investments</h1>
        <p className="text-sm text-ink-soft">
          Project SIPs and lump sums with compound growth and inflation.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card title="New plan" className="lg:col-span-1 animate-enter" tone="elevated">
          <div className="space-y-3">
            <div>
              <Label htmlFor="imode">Mode</Label>
              <Select value={mode} onChange={(e) => setMode(e.target.value as "sip" | "lumpsum")}>
                <option value="sip">SIP (monthly)</option>
                <option value="lumpsum">Lump sum</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="iname">Name</Label>
              <Input id="iname" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            {mode === "sip" ? (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="imon">Monthly</Label>
                  <Input
                    id="imon"
                    type="number"
                    value={monthly}
                    onChange={(e) => setMonthly(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="istep">Annual step-up %</Label>
                  <Input
                    id="istep"
                    type="number"
                    value={stepUp}
                    onChange={(e) => setStepUp(e.target.value)}
                  />
                </div>
              </div>
            ) : (
              <div>
                <Label htmlFor="iini">Initial amount</Label>
                <Input
                  id="iini"
                  type="number"
                  value={initial}
                  onChange={(e) => setInitial(e.target.value)}
                />
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="irate">Expected return %</Label>
                <Input
                  id="irate"
                  type="number"
                  step="0.1"
                  value={rate}
                  onChange={(e) => setRate(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="iyears">Years</Label>
                <Input
                  id="iyears"
                  type="number"
                  value={years}
                  onChange={(e) => setYears(e.target.value)}
                />
              </div>
            </div>
            <div>
              <Label htmlFor="iinfl">Inflation %</Label>
              <Input
                id="iinfl"
                type="number"
                step="0.1"
                value={inflation}
                onChange={(e) => setInflation(e.target.value)}
              />
            </div>
            <Button onClick={add} className="w-full" loading={adding}>
              <Plus className="h-4 w-4" />
              {adding ? "Saving…" : "Save plan"}
            </Button>
          </div>
        </Card>

        <Card title="Live projection" className="lg:col-span-2 animate-enter" tone="elevated">
          <div className="grid grid-cols-2 gap-3 stagger sm:grid-cols-4">
            {[
              { label: "Final value", value: previewSummary.finalValue, tone: "text-primary-700 dark:text-primary-300" },
              { label: "Invested", value: previewSummary.invested, tone: "text-ink" },
              { label: "Gains", value: previewSummary.gains, tone: "text-primary-700 dark:text-primary-300" },
              { label: "Real value", value: previewSummary.realValue, tone: "text-ink" },
            ].map((k, i) => (
              <div
                key={k.label}
                className="animate-enter rounded-xl border border-border bg-bg-soft p-3 shadow-card"
                style={{ ["--i" as string]: i } as React.CSSProperties}
              >
                <p className="text-xs text-ink-soft">{k.label}</p>
                <p className={`font-display mt-1 text-2xl font-semibold tracking-tight tabular-nums ${k.tone}`}>
                  {formatMoney(k.value, currency, { compact: true })}
                </p>
              </div>
            ))}
          </div>
          <div className="mt-4">
            <InvestmentGrowth data={previewProjection} />
          </div>
        </Card>
      </div>

      <Card title="Saved plans" className="animate-enter">
        {inv.data.length === 0 ? (
          <p className="py-6 text-center text-sm text-ink-soft">
            No plans saved yet. Use the form above to create one.
          </p>
        ) : (
          <ul className="grid grid-cols-1 gap-3 stagger md:grid-cols-2">
            {planViews.map(({ plan: p, summary: s, projection: proj }, i) => {
              return (
                <li
                  key={p.id}
                  className="animate-enter rounded-2xl border border-border bg-surface p-4 shadow-card transition-shadow duration-300 ease-out-expo hover:shadow-card-hover"
                  style={{ ["--i" as string]: i } as React.CSSProperties}
                >
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary-50 text-primary-600 dark:bg-primary-tint dark:text-primary-300">
                      <TrendingUp className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink">{p.name}</p>
                      <p className="text-xs text-ink-soft">
                        {p.mode === "sip"
                          ? `${formatMoney(p.monthly ?? 0, currency, { compact: true })}/mo · ${p.annualRate}% · ${p.years}y`
                          : `${formatMoney(p.initial ?? 0, currency, { compact: true })} · ${p.annualRate}% · ${p.years}y`}
                      </p>
                    </div>
                    <Badge tone="success">
                      {formatMoney(s.finalValue, currency, { compact: true })}
                    </Badge>
                  </div>
                  <div className="mt-3">
                    <InvestmentGrowth data={proj} />
                  </div>
                  <div className="mt-3 flex justify-end">
                    <Button variant="ghost" size="sm" onClick={() => inv.remove(p.id)}>
                      <Trash2 className="h-4 w-4" /> Delete
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
