"use client";
import dynamic from "next/dynamic";

export const MonthlyTrend = dynamic(
  () => import("./MonthlyTrendImpl").then((m) => m.MonthlyTrendImpl),
  { ssr: false }
);
