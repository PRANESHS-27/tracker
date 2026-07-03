import { addMonths, format, parseISO } from "date-fns";
import type { Loan } from "@/types";

export type AmortRow = {
  monthIndex: number;       // 1-based
  date: string;             // ISO yyyy-MM
  payment: number;          // minor units
  interest: number;         // minor units
  principal: number;        // minor units
  balance: number;          // minor units remaining
};

export function calculateEMI(principal: number, annualRate: number, months: number): number {
  if (principal <= 0 || months <= 0) return 0;
  const r = annualRate / 12 / 100;
  if (r === 0) return Math.round(principal / months);
  const pow = Math.pow(1 + r, months);
  return Math.round((principal * r * pow) / (pow - 1));
}

export function buildAmortization(loan: Loan): AmortRow[] {
  const r = loan.annualRate / 12 / 100;
  const emi = calculateEMI(loan.principal, loan.annualRate, loan.tenureMonths);
  const extra = loan.extraPayment ?? 0;
  const rows: AmortRow[] = [];
  let balance = loan.principal;
  const start = parseISO(loan.startDate);
  let i = 0;
  // Cap at loan.tenureMonths * 2 to avoid infinite loops when extra payments are huge.
  while (balance > 0 && i < loan.tenureMonths * 2) {
    const interest = Math.round(balance * r);
    let principal = emi - interest;
    let payment = emi;
    if (extra > 0) {
      payment += extra;
      principal += extra;
    }
    if (principal > balance) {
      principal = balance;
      payment = principal + interest;
    }
    balance = Math.max(0, balance - principal);
    rows.push({
      monthIndex: i + 1,
      date: format(addMonths(start, i), "yyyy-MM"),
      payment,
      interest,
      principal,
      balance,
    });
    if (balance === 0) break;
    i++;
  }
  return rows;
}

export function loanSummary(loan: Loan) {
  const rows = buildAmortization(loan);
  const totalPayment = rows.reduce((s, r) => s + r.payment, 0);
  const totalInterest = rows.reduce((s, r) => s + r.interest, 0);
  const last = rows[rows.length - 1];
  const payoffDate = last ? last.date : loan.startDate;
  return {
    emi: calculateEMI(loan.principal, loan.annualRate, loan.tenureMonths),
    totalPayment,
    totalInterest,
    payoffDate,
    monthsToPayoff: rows.length,
  };
}

export function compareExtraPayment(loan: Loan, extra: number) {
  const base = loanSummary(loan);
  const adjusted: Loan = { ...loan, extraPayment: extra };
  const withExtra = loanSummary(adjusted);
  return {
    monthsSaved: Math.max(0, base.monthsToPayoff - withExtra.monthsToPayoff),
    interestSaved: Math.max(0, base.totalInterest - withExtra.totalInterest),
    withExtra,
  };
}
