"use client";
import dynamic from "next/dynamic";

export const LoanAmortizationChart = dynamic(
  () => import("./LoanAmortizationImpl").then((m) => m.LoanAmortizationChartImpl),
  { ssr: false }
);
