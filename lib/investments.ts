import type { InvestmentPlan } from "@/types";

export type YearPoint = {
  year: number;
  invested: number;
  value: number;
  realValue: number; // adjusted for inflation
};

export function sipFutureValue(
  monthly: number,
  annualRate: number,
  years: number,
  stepUpPct = 0
): { invested: number; value: number } {
  const i = annualRate / 12 / 100;
  const n = years * 12;
  if (i === 0) return { invested: monthly * n, value: monthly * n };
  // No step-up baseline
  if (stepUpPct === 0) {
    const value = monthly * ((Math.pow(1 + i, n) - 1) / i) * (1 + i);
    return { invested: monthly * n, value: Math.round(value) };
  }
  // With step-up: simulate month by month.
  let value = 0;
  let invested = 0;
  let currentMonthly = monthly;
  for (let m = 1; m <= n; m++) {
    // Apply step-up at the start of each new year (every 12 months).
    if (m > 1 && (m - 1) % 12 === 0) currentMonthly *= 1 + stepUpPct / 100;
    value = (value + currentMonthly) * (1 + i);
    invested += currentMonthly;
  }
  return { invested: Math.round(invested), value: Math.round(value) };
}

export function lumpsumFutureValue(
  principal: number,
  annualRate: number,
  years: number
): { invested: number; value: number } {
  const i = annualRate / 100;
  return { invested: principal, value: Math.round(principal * Math.pow(1 + i, years)) };
}

export function investmentProjection(plan: InvestmentPlan): YearPoint[] {
  const i = plan.annualRate / 100;
  const inflation = (plan.inflationPct ?? 6) / 100;
  const out: YearPoint[] = [];
  if (plan.mode === "sip") {
    let value = 0;
    let invested = 0;
    let monthly = plan.monthly ?? 0;
    for (let y = 1; y <= plan.years; y++) {
      for (let m = 0; m < 12; m++) {
        value = (value + monthly) * (1 + i / 12);
        invested += monthly;
      }
      if (y < plan.years && (plan.stepUpPct ?? 0) > 0) {
        monthly *= 1 + (plan.stepUpPct ?? 0) / 100;
      }
      const realValue = value / Math.pow(1 + inflation, y);
      out.push({
        year: y,
        invested: Math.round(invested),
        value: Math.round(value),
        realValue: Math.round(realValue),
      });
    }
  } else {
    const principal = plan.initial ?? 0;
    for (let y = 1; y <= plan.years; y++) {
      const value = principal * Math.pow(1 + i, y);
      const realValue = value / Math.pow(1 + inflation, y);
      out.push({
        year: y,
        invested: principal,
        value: Math.round(value),
        realValue: Math.round(realValue),
      });
    }
  }
  return out;
}

export function planSummary(plan: InvestmentPlan) {
  const proj = investmentProjection(plan);
  const last = proj[proj.length - 1] ?? { invested: 0, value: 0, realValue: 0 };
  const gains = last.value - last.invested;
  return {
    finalValue: last.value,
    invested: last.invested,
    gains,
    realValue: last.realValue,
  };
}
