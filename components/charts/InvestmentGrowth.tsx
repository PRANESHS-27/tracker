"use client";
import dynamic from "next/dynamic";

export const InvestmentGrowth = dynamic(
  () => import("./InvestmentGrowthImpl").then((m) => m.InvestmentGrowthImpl),
  { ssr: false }
);
