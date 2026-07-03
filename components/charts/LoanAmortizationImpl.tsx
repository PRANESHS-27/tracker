"use client";
import { useMemo } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useCurrency } from "@/components/layout/CurrencyProvider";
import { useTheme } from "@/components/layout/ThemeProvider";
import { formatMoney } from "@/lib/money";

export function LoanAmortizationChartImpl({
  rows,
}: {
  rows: { monthIndex: number; date: string; balance: number; interest: number; principal: number }[];
}) {
  const { currency } = useCurrency();
  // Theme-aware axis / grid / tooltip so the line chart stays legible
  // in both light and dark modes. The line strokes (green/red) stay
  // constant — they read fine on both surfaces.
  const { resolved } = useTheme();
  const axis = resolved === "dark" ? "#9aaaa1" : "#4B5A50";
  const grid = resolved === "dark" ? "#1f2a25" : "#EAF7EE";
  const tooltipBg = resolved === "dark" ? "#11181f" : "#ffffff";
  const tooltipBorder = resolved === "dark" ? "#1f2a25" : "#CDEED7";
  // Show yearly aggregates so the line stays readable across a 3-30 year loan.
  // Memoize so a parent re-render (e.g. typing in a sibling input) doesn't
  // re-do the O(N) aggregation + re-trigger the ResponsiveContainer's
  // internal ResizeObserver, which can flash the chart to zero height.
  const data = useMemo(() => {
    const yearly = new Map<
      number,
      { year: number; balance: number; interest: number; principal: number }
    >();
    for (const r of rows) {
      const year = Number(r.date.slice(0, 4));
      const cur = yearly.get(year) ?? {
        year,
        balance: r.balance,
        interest: 0,
        principal: 0,
      };
      cur.interest += r.interest;
      cur.principal += r.principal;
      cur.balance = r.balance;
      yearly.set(year, cur);
    }
    return Array.from(yearly.values());
  }, [rows]);

  if (data.length === 0) {
    return <p className="py-6 text-center text-sm text-ink-soft">No data yet.</p>;
  }

  return (
    <div className="h-72 min-h-[288px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={grid} vertical={false} />
          <XAxis
            dataKey="year"
            tick={{ fill: axis, fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            allowDecimals={false}
          />
          <YAxis
            tick={{ fill: axis, fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v: number) => formatMoney(v, currency, { compact: true })}
            width={60}
          />
          <Tooltip
            contentStyle={{
              borderRadius: 14,
              borderColor: tooltipBorder,
              background: tooltipBg,
              boxShadow: "var(--shadow-card)",
              fontSize: 12,
            }}
            cursor={{ stroke: axis, strokeWidth: 1, strokeDasharray: "3 3" }}
            formatter={(value: number, name: string) => [
              formatMoney(value, currency),
              name,
            ]}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Line
            type="monotone"
            dataKey="balance"
            stroke="#1F9D55"
            strokeWidth={2}
            dot={false}
            name="Balance"
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="principal"
            stroke="#16823F"
            strokeWidth={2}
            dot={false}
            name="Principal/yr"
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="interest"
            stroke="#D24B4B"
            strokeWidth={2}
            dot={false}
            name="Interest/yr"
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
