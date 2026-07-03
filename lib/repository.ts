import type { Budget, ID, InvestmentPlan, Loan, RecurringRule, Transaction } from "@/types";

// Storage contract. Every backend (localStorage now, Supabase/Firebase later)
// implements this. UI code only ever sees the interface.
export interface Repository {
  // Transactions
  listTransactions(): Promise<Transaction[]>;
  addTransaction(t: Omit<Transaction, "id">): Promise<Transaction>;
  updateTransaction(id: ID, patch: Partial<Transaction>): Promise<Transaction>;
  deleteTransaction(id: ID): Promise<void>;

  // Budgets
  listBudgets(): Promise<Budget[]>;
  setBudget(categoryId: ID, monthly: number): Promise<Budget>;
  deleteBudget(id: ID): Promise<void>;

  // Loans
  listLoans(): Promise<Loan[]>;
  addLoan(l: Omit<Loan, "id">): Promise<Loan>;
  updateLoan(id: ID, patch: Partial<Loan>): Promise<Loan>;
  deleteLoan(id: ID): Promise<void>;

  // Investment plans
  listInvestments(): Promise<InvestmentPlan[]>;
  addInvestment(p: Omit<InvestmentPlan, "id">): Promise<InvestmentPlan>;
  updateInvestment(id: ID, patch: Partial<InvestmentPlan>): Promise<InvestmentPlan>;
  deleteInvestment(id: ID): Promise<void>;

  // Recurring rules — see lib/recurring.ts and
  // components/transactions/RecurringSection.tsx. The materialized
  // transactions live in the regular `transactions` table with
  // `recurringRuleId` set; these methods only manage the rules.
  listRecurringRules(): Promise<RecurringRule[]>;
  addRecurringRule(r: Omit<RecurringRule, "id">): Promise<RecurringRule>;
  updateRecurringRule(id: ID, patch: Partial<RecurringRule>): Promise<RecurringRule>;
  deleteRecurringRule(id: ID): Promise<void>;
}

let active: Repository | null = null;

export function setRepository(r: Repository) {
  active = r;
}

export function repo(): Repository {
  if (active) return active;
  // Lazy default: load the local repo on first use so call-sites that run
  // before AuthProvider mounts (e.g. SSR of a client page) don't throw.
  // Doing it synchronously is fine — localRepo.ts is safe to import in any
  // environment because all its storage calls are guarded with
  // `typeof window === "undefined"`.
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { localRepo } = require("./localRepo") as typeof import("./localRepo");
  active = localRepo;
  return active;
}

export function newId(): ID {
  return (
    Date.now().toString(36) +
    Math.random().toString(36).slice(2, 8)
  );
}
