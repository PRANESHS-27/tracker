"use client";
import dynamic from "next/dynamic";

// recharts 3.x's ResponsiveContainer measures its parent with a
// ResizeObserver on mount. During Next.js SSR the parent has no measured
// size, so it renders with width(-1) / height(-1) and the dev overlay
// surfaces a warning as the red "1 error" toast. Skipping SSR for the
// whole chart component is the simplest fix — the in-memory data cache
// in hooks/useData.ts hydrates synchronously, so the chart paints on
// the first client frame with no loading flash.
export const CategoryDetailChart = dynamic(
  () =>
    import("./CategoryDetailChartImpl").then((m) => m.CategoryDetailChartImpl),
  { ssr: false }
);
