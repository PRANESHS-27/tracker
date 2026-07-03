"use client";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useCurrency } from "@/components/layout/CurrencyProvider";
import { useTheme } from "@/components/layout/ThemeProvider";
import { formatMoney } from "@/lib/money";

export function InvestmentGrowthImpl({
  data,
}: {
  data: { year: number; invested: number; value: number; realValue: number }[];
}) {
  const { currency } = useCurrency();
  const { resolved } = useTheme();
  const axis = resolved === "dark" ? "#9aaaa1" : "#4B5A50";
  const grid = resolved === "dark" ? "#1f2a25" : "#EAF7EE";
  const tooltipBg = resolved === "dark" ? "#11181f" : "#ffffff";
  const tooltipBorder = resolved === "dark" ? "#1f2a25" : "#CDEED7";
  if (data.length === 0) {
    return <p className="py-6 text-center text-sm text-ink-soft">Add a plan to see its growth.</p>;
  }
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="val" x1="0" x2="0" y1="0" y2="1">
              <stop offset="5%" stopColor="#1F9D55" stopOpacity={0.5} />
              <stop offset="95%" stopColor="#1F9D55" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="inv" x1="0" x2="0" y1="0" y2="1">
              <stop offset="5%" stopColor="#4B5A50" stopOpacity={0.3} />
              <stop offset="95%" stopColor="#4B5A50" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={grid} vertical={false} />
          <XAxis dataKey="year" tick={{ fill: axis, fontSize: 12 }} axisLine={false} tickLine={false} />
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
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Area type="monotone" dataKey="invested" stroke="#4B5A50" fill="url(#inv)" name="Invested" isAnimationActive={false} />
          <Area type="monotone" dataKey="value" stroke="#1F9D55" fill="url(#val)" name="Future value" strokeWidth={2} isAnimationActive={false} />
          <Line type="monotone" dataKey="realValue" stroke="#16823F" strokeDasharray="4 3" dot={false} name="Real value (inflation-adjusted)" isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
