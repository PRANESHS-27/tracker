"use client";
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { useCurrency } from "@/components/layout/CurrencyProvider";
import { useTheme } from "@/components/layout/ThemeProvider";
import { formatMoney } from "@/lib/money";

export function SpendingByCategoryImpl({
  data,
}: {
  data: { categoryId: string; name: string; color: string; amount: number }[];
}) {
  const { currency } = useCurrency();
  // Tooltip bg/border follow the theme; the pie slice stroke is the
  // surface color (not #fff) so the gaps between slices blend with the
  // page in dark mode instead of showing bright white separators.
  const { resolved } = useTheme();
  const tooltipBg = resolved === "dark" ? "#11181f" : "#ffffff";
  const tooltipBorder = resolved === "dark" ? "#1f2a25" : "#CDEED7";
  const sliceStroke = resolved === "dark" ? "#11181f" : "#fff";
  if (data.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-ink-soft">No expenses this month yet.</p>
    );
  }
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="amount"
            nameKey="name"
            innerRadius={55}
            outerRadius={90}
            stroke={sliceStroke}
            strokeWidth={2}
            isAnimationActive={false}
          >
            {data.map((d) => (
              <Cell key={d.categoryId} fill={d.color} />
            ))}
          </Pie>
          <Tooltip
            contentStyle={{
              borderRadius: 14,
              borderColor: tooltipBorder,
              background: tooltipBg,
              boxShadow: "var(--shadow-card)",
              fontSize: 12,
            }}
            formatter={(value: number) => formatMoney(value, currency)}
          />
        </PieChart>
      </ResponsiveContainer>
      <ul className="mt-3 grid grid-cols-2 gap-2 text-xs">
        {data.slice(0, 6).map((d) => (
          <li key={d.categoryId} className="flex items-center gap-2">
            <span
              className="inline-block h-2.5 w-2.5 rounded-sm"
              style={{ background: d.color }}
            />
            <span className="truncate text-ink-soft">{d.name}</span>
            <span className="ml-auto font-medium tabular-nums text-ink">
              {formatMoney(d.amount, currency, { compact: true })}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
