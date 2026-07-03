import { addDays, format, subDays, subMonths } from "date-fns";
import type { Budget, InvestmentPlan, Loan, Transaction } from "@/types";
import { majorToMinor } from "./money";
import { newId } from "./repository";

const now = new Date();
const iso = (d: Date) => format(d, "yyyy-MM-dd");

function t(
  type: "expense" | "income",
  amountMajor: number,
  categoryId: string,
  daysAgo: number,
  note?: string
): Transaction {
  return {
    id: newId(),
    type,
    amount: majorToMinor(amountMajor),
    categoryId,
    date: iso(subDays(now, daysAgo)),
    note,
  };
}

export const SAMPLE_TX: Transaction[] = [
  // This month — income
  t("income", 85000, "salary", 1, "Monthly salary"),
  t("income", 12000, "freelance", 8, "Side project"),

  // This month — expenses (varied categories)
  t("expense", 18000, "rent", 2, "Apartment rent"),
  t("expense", 4200, "groceries", 1, "Weekly groceries"),
  t("expense", 1850, "food", 1, "Dinner with friends"),
  t("expense", 850,  "transport", 0, "Uber"),
  t("expense", 320,  "subscriptions", 3, "Netflix"),
  t("expense", 220,  "subscriptions", 5, "Spotify"),
  t("expense", 1500, "utilities", 6, "Electricity bill"),
  t("expense", 680,  "entertainment", 4, "Movie night"),
  t("expense", 2400, "shopping", 7, "New shoes"),
  t("expense", 980,  "food", 2, "Brunch"),
  t("expense", 1450, "food", 5, "Groceries top-up"),
  t("expense", 6400, "emi", 10, "Car loan EMI"),

  // Anomaly: huge purchase
  t("expense", 22000, "shopping", 9, "Laptop"),

  // Last month — for trend lines
  t("income", 85000, "salary", 31, "Monthly salary"),
  t("expense", 18000, "rent", 33, "Rent"),
  t("expense", 5100, "groceries", 32, "Groceries"),
  t("expense", 4400, "food", 35, "Dining"),
  t("expense", 1200, "transport", 36, "Petrol"),
  t("expense", 320, "subscriptions", 40, "Netflix"),
  t("expense", 1450, "utilities", 38, "Electricity"),
  t("expense", 6400, "emi", 41, "Car loan EMI"),
  t("expense", 1800, "entertainment", 45, "Concert"),

  // 2 months ago
  t("income", 85000, "salary", 62, "Salary"),
  t("expense", 18000, "rent", 64, "Rent"),
  t("expense", 4500, "groceries", 65, "Groceries"),
  t("expense", 3900, "food", 68, "Dining"),
  t("expense", 6400, "emi", 70, "Car loan EMI"),
];

export const SAMPLE_BUDGETS: Budget[] = [
  { id: newId(), categoryId: "food",          monthly: majorToMinor(6000) },
  { id: newId(), categoryId: "groceries",     monthly: majorToMinor(6000) },
  { id: newId(), categoryId: "transport",     monthly: majorToMinor(3000) },
  { id: newId(), categoryId: "entertainment", monthly: majorToMinor(2000) },
  { id: newId(), categoryId: "shopping",      monthly: majorToMinor(5000) },
  { id: newId(), categoryId: "subscriptions", monthly: majorToMinor(1000) },
];

export const SAMPLE_LOANS: Loan[] = [
  {
    id: newId(),
    name: "Car Loan",
    principal: majorToMinor(450000),
    annualRate: 8.5,
    tenureMonths: 60,
    startDate: iso(subMonths(now, 14)),
  },
  {
    id: newId(),
    name: "Personal Loan",
    principal: majorToMinor(200000),
    annualRate: 11.0,
    tenureMonths: 36,
    startDate: iso(subMonths(now, 6)),
  },
];

export const SAMPLE_INVESTMENTS: InvestmentPlan[] = [
  {
    id: newId(),
    name: "Index Fund SIP",
    mode: "sip",
    monthly: majorToMinor(10000),
    annualRate: 12,
    years: 15,
    stepUpPct: 10,
    inflationPct: 6,
  },
  {
    id: newId(),
    name: "Lump Sum Equity",
    mode: "lumpsum",
    initial: majorToMinor(200000),
    annualRate: 10,
    years: 10,
    inflationPct: 6,
  },
];

// Used by AISummary to compute a hash so we can cache the Groq response.
export function fingerprint(
  tx: Transaction[],
  budgets: Budget[]
): string {
  const sig = tx
    .map((t) => `${t.date}|${t.type}|${t.amount}|${t.categoryId}`)
    .sort()
    .join(";");
  const bsig = budgets
    .map((b) => `${b.categoryId}:${b.monthly}`)
    .sort()
    .join(";");
  return `${sig}#${bsig}`;
}
