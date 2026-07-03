"use client";
import { useMemo } from "react";
import clsx from "clsx";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { TrendingDown, TrendingUp } from "lucide-react";
import { useCurrency } from "@/components/layout/CurrencyProvider";
import { useTheme } from "@/components/layout/ThemeProvider";
import { formatMoney } from "@/lib/money";

// ---------------------------------------------------------------------------
// CategoryDetailChart
// ---------------------------------------------------------------------------
// Bar chart of a single category's monthly spend for the last N months.
// Used inside the "click a category" detail modal. Renders each bar in
// the category's own color so the user can immediately tell which
// category they're looking at, and highlights the most recent month in
// a stronger shade to draw the eye to "now".
//
// We use bars (not a line) because the X axis is discrete months — a
// line implies a continuous value between months, which is wrong (the
// user spent ₹0 on food last June; that's not "between" two values).

export function CategoryDetailChartImpl({
  data,
  categoryName,
  categoryColor,
}: {
  data: { month: string; amount: number; date: Date }[];
  categoryName: string;
  categoryColor: string;
}) {
  const { currency } = useCurrency();
  // Recharts uses inline SVG attributes that can't read CSS variables.
  // Pick the right literal here so axis/grid/tooltip stay legible in
  // both themes. The bar color is the category's own (passed in) and
  // works on both surfaces.
  const { resolved } = useTheme();
  const axis = resolved === "dark" ? "#9aaaa1" : "#4B5A50";
  const grid = resolved === "dark" ? "#1f2a25" : "#EAF7EE";
  const tooltipBg = resolved === "dark" ? "#11181f" : "#ffffff";
  const tooltipBorder = resolved === "dark" ? "#1f2a25" : "#CDEED7";
  const cursor = resolved === "dark" ? "rgba(255,255,255,0.06)" : "rgba(31,157,85,0.06)";

  // Highlight the most recent month with a stronger color so the eye
  // goes to "right now" first, then reads back through the trend.
  const lastIndex = data.length - 1;

  // Quick stats shown above the chart: total, average, and a directional
  // indicator that compares the latest month to the average of the
  // previous months. "Spike" / "Calm" copy mirrors what the user
  // actually feels looking at the bars.
  const stats = useMemo(() => {
    const total = data.reduce((s, d) => s + d.amount, 0);
    const nonZero = data.filter((d) => d.amount > 0);
    const avg = nonZero.length === 0 ? 0 : nonZero.reduce((s, d) => s + d.amount, 0) / nonZero.length;
    const latest = data[lastIndex]?.amount ?? 0;
    const priorAvg =
      data.slice(0, -1).filter((d) => d.amount > 0).reduce((s, d) => s + d.amount, 0) /
      Math.max(1, data.slice(0, -1).filter((d) => d.amount > 0).length);
    const trend = latest > priorAvg ? "up" : latest < priorAvg ? "down" : "flat";
    return { total, avg, latest, trend };
  }, [data, lastIndex]);

  if (data.every((d) => d.amount === 0)) {
    return (
      <p className="py-6 text-center text-sm text-ink-soft">
        No spending in {categoryName} over this period.
      </p>
    );
  }

  return (
    <div>
      <div className="grid grid-cols-3 gap-3 pb-4">
        <div className="rounded-xl border border-border bg-primary-tint p-3">
          <p className="text-[10px] uppercase tracking-wide text-ink-soft">This month</p>
          <p className="mt-0.5 font-display text-lg font-semibold tabular-nums text-ink">
            {formatMoney(stats.latest, currency, { compact: true })}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-primary-tint p-3">
          <p className="text-[10px] uppercase tracking-wide text-ink-soft">
            {data.length}-month average
          </p>
          <p className="mt-0.5 font-display text-lg font-semibold tabular-nums text-ink">
            {formatMoney(stats.avg, currency, { compact: true })}
          </p>
        </div>
        <div
          className="rounded-xl border border-border bg-primary-tint p-3"
          aria-label={
            stats.trend === "up"
              ? "Spending trending up"
              : stats.trend === "down"
                ? "Spending trending down"
                : "Spending flat"
          }
        >
          <p className="text-[10px] uppercase tracking-wide text-ink-soft">vs prior</p>
          <p
            className={clsx(
              "mt-0.5 inline-flex items-center gap-1 font-display text-lg font-semibold tabular-nums",
              stats.trend === "down" && "text-primary-700 dark:text-primary-300",
              stats.trend === "up" && "text-danger",
              stats.trend === "flat" && "text-ink-soft"
            )}
          >
            {stats.trend === "up" ? (
              <TrendingUp className="h-4 w-4" />
            ) : stats.trend === "down" ? (
              <TrendingDown className="h-4 w-4" />
            ) : null}
            {stats.trend === "flat"
              ? "flat"
              : `${Math.round(((stats.latest - stats.avg) / Math.max(1, stats.avg)) * 100)}%`}
          </p>
        </div>
      </div>
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
            <CartesianGrid stroke={grid} vertical={false} />
            <XAxis
              dataKey="month"
              tick={{ fill: axis, fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: axis, fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => formatMoney(v, currency, { compact: true })}
              width={56}
            />
            <Tooltip
              contentStyle={{
                borderRadius: 14,
                borderColor: tooltipBorder,
                background: tooltipBg,
                boxShadow: "var(--shadow-card)",
                fontSize: 12,
              }}
              cursor={{ fill: cursor }}
              formatter={(value: number) => [
                formatMoney(value, currency),
                categoryName,
              ]}
            />
            <Bar dataKey="amount" radius={[6, 6, 0, 0]}>
              {data.map((_, i) => (
                <Cell
                  key={i}
                  // Latest month gets the full color; earlier months
                  // are tinted lighter so the visual weight shifts
                  // toward "now". Uses opacity, not a separate
                  // color, so the chart still reads as one
                  // category.
                  fill={categoryColor}
                  fillOpacity={i === lastIndex ? 1 : 0.45}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
