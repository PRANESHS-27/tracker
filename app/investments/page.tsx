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
        <h1 className="text-2xl font-semibold text-ink">Investments</h1>
        <p className="text-sm text-ink-soft">
          Project SIPs and lump sums with compound growth and inflation.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card title="New plan" className="lg:col-span-1">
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
            <Button onClick={add} className="w-full" disabled={adding}>
              {adding ? (
                <span className="h-4 w-4 animate-spin-slow rounded-full border-2 border-white/40 border-t-white" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              {adding ? "Saving…" : "Save plan"}
            </Button>
          </div>
        </Card>

        <Card title="Live projection" className="lg:col-span-2">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-primary-100 bg-primary-50/40 p-3 dark:border-border dark:bg-primary-tint">
              <p className="text-xs text-ink-soft">Final value</p>
              <p className="text-lg font-semibold text-primary-700">
                {formatMoney(previewSummary.finalValue, currency, { compact: true })}
              </p>
            </div>
            <div className="rounded-xl border border-primary-100 bg-primary-50/40 p-3 dark:border-border dark:bg-primary-tint">
              <p className="text-xs text-ink-soft">Invested</p>
              <p className="text-lg font-semibold text-ink">
                {formatMoney(previewSummary.invested, currency, { compact: true })}
              </p>
            </div>
            <div className="rounded-xl border border-primary-100 bg-primary-50/40 p-3 dark:border-border dark:bg-primary-tint">
              <p className="text-xs text-ink-soft">Gains</p>
              <p className="text-lg font-semibold text-primary-700">
                {formatMoney(previewSummary.gains, currency, { compact: true })}
              </p>
            </div>
            <div className="rounded-xl border border-primary-100 bg-primary-50/40 p-3 dark:border-border dark:bg-primary-tint">
              <p className="text-xs text-ink-soft">Real value</p>
              <p className="text-lg font-semibold text-ink">
                {formatMoney(previewSummary.realValue, currency, { compact: true })}
              </p>
            </div>
          </div>
          <div className="mt-4">
            <InvestmentGrowth data={previewProjection} />
          </div>
        </Card>
      </div>

      <Card title="Saved plans">
        {inv.data.length === 0 ? (
          <p className="py-6 text-center text-sm text-ink-soft">
            No plans saved yet. Use the form above to create one.
          </p>
        ) : (
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {inv.data.map((p) => {
              const s = planSummary(p);
              const proj = investmentProjection(p);
              return (
                <li
                  key={p.id}
                  className="rounded-2xl border border-primary-100 bg-surface p-4 dark:border-border"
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
