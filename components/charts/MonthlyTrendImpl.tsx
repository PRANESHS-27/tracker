"use client";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useCurrency } from "@/components/layout/CurrencyProvider";
import { useTheme } from "@/components/layout/ThemeProvider";
import { formatMoney } from "@/lib/money";

export function MonthlyTrendImpl({
  data,
}: {
  data: { month: string; income: number; expense: number; net: number }[];
}) {
  const { currency } = useCurrency();
  // The chart text/grid colors swap with the theme so axis labels stay
  // legible on both light and dark surfaces. The primary/danger area
  // gradients stay constant — the green/red works in both modes.
  const { resolved } = useTheme();
  const axis = resolved === "dark" ? "#9aaaa1" : "#4B5A50";
  const grid = resolved === "dark" ? "#1f2a25" : "#EAF7EE";
  const tooltipBg = resolved === "dark" ? "#11181f" : "#ffffff";
  const tooltipBorder = resolved === "dark" ? "#1f2a25" : "#CDEED7";
  if (data.length === 0) {
    return <p className="py-6 text-center text-sm text-ink-soft">No history yet.</p>;
  }
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
          <defs>
            <linearGradient id="inc" x1="0" x2="0" y1="0" y2="1">
              <stop offset="5%" stopColor="#1F9D55" stopOpacity={0.45} />
              <stop offset="95%" stopColor="#1F9D55" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="exp" x1="0" x2="0" y1="0" y2="1">
              <stop offset="5%" stopColor="#D24B4B" stopOpacity={0.35} />
              <stop offset="95%" stopColor="#D24B4B" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={grid} vertical={false} />
          <XAxis dataKey="month" tick={{ fill: axis, fontSize: 12 }} axisLine={false} tickLine={false} />
          <YAxis
            tick={{ fill: axis, fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v) => formatMoney(v, currency, { compact: true })}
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
            formatter={(value: number, name) => [formatMoney(value, currency), name]}
          />
          <Area type="monotone" dataKey="income" stroke="#1F9D55" fill="url(#inc)" strokeWidth={2} isAnimationActive={false} />
          <Area type="monotone" dataKey="expense" stroke="#D24B4B" fill="url(#exp)" strokeWidth={2} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
