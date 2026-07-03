import type { Budget, ID, InvestmentPlan, Loan, RecurringRule, Transaction } from "@/types";
import { newId, type Repository } from "./repository";

// One set of localStorage keys per signed-in user, so two users on the same
// browser see their own data. The "local" key is the signed-out fallback.
function k(uid: string | null, kind: "tx" | "budgets" | "loans" | "inv" | "recurring") {
  const prefix = uid ? `fa.${uid}.` : "fa.local.";
  return {
    tx: prefix + "tx.v1",
    budgets: prefix + "budgets.v1",
    loans: prefix + "loans.v1",
    inv: prefix + "inv.v1",
    recurring: prefix + "recurring.v1",
  }[kind];
}

let _userId: string | null = null;

export function setLocalUser(uid: string | null) {
  _userId = uid;
}

export function getLocalUser(): string | null {
  return _userId;
}

function read<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write<T>(key: string, value: T) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(key, JSON.stringify(value));
  // Fire a storage event so other tabs / hooks listening to the same key refresh.
  window.dispatchEvent(new StorageEvent("storage", { key, newValue: JSON.stringify(value) }));
}

export const localRepo: Repository = {
  // Transactions
  async listTransactions() {
    return read<Transaction[]>(k(_userId, "tx"), []);
  },
  async addTransaction(t) {
    const list = await this.listTransactions();
    const created: Transaction = { ...t, id: newId() };
    write(k(_userId, "tx"), [created, ...list]);
    return created;
  },
  async updateTransaction(id, patch) {
    const list = await this.listTransactions();
    const next = list.map((t) => (t.id === id ? { ...t, ...patch } : t));
    write(k(_userId, "tx"), next);
    return next.find((t) => t.id === id)!;
  },
  async deleteTransaction(id) {
    const list = await this.listTransactions();
    write(k(_userId, "tx"), list.filter((t) => t.id !== id));
  },

  // Budgets
  async listBudgets() {
    return read<Budget[]>(k(_userId, "budgets"), []);
  },
  async setBudget(categoryId, monthly) {
    const list = await this.listBudgets();
    const existing = list.find((b) => b.categoryId === categoryId);
    let next: Budget[];
    let saved: Budget;
    if (existing) {
      saved = { ...existing, monthly };
      next = list.map((b) => (b.id === existing.id ? saved : b));
    } else {
      saved = { id: newId(), categoryId, monthly };
      next = [...list, saved];
    }
    write(k(_userId, "budgets"), next);
    return saved;
  },
  async deleteBudget(id) {
    const list = await this.listBudgets();
    write(k(_userId, "budgets"), list.filter((b) => b.id !== id));
  },

  // Loans
  async listLoans() {
    return read<Loan[]>(k(_userId, "loans"), []);
  },
  async addLoan(l) {
    const list = await this.listLoans();
    const created: Loan = { ...l, id: newId() };
    write(k(_userId, "loans"), [created, ...list]);
    return created;
  },
  async updateLoan(id, patch) {
    const list = await this.listLoans();
    const next = list.map((l) => (l.id === id ? { ...l, ...patch } : l));
    write(k(_userId, "loans"), next);
    return next.find((l) => l.id === id)!;
  },
  async deleteLoan(id) {
    const list = await this.listLoans();
    write(k(_userId, "loans"), list.filter((l) => l.id !== id));
  },

  // Investments
  async listInvestments() {
    return read<InvestmentPlan[]>(k(_userId, "inv"), []);
  },
  async addInvestment(p) {
    const list = await this.listInvestments();
    const created: InvestmentPlan = { ...p, id: newId() };
    write(k(_userId, "inv"), [created, ...list]);
    return created;
  },
  async updateInvestment(id, patch) {
    const list = await this.listInvestments();
    const next = list.map((p) => (p.id === id ? { ...p, ...patch } : p));
    write(k(_userId, "inv"), next);
    return next.find((p) => p.id === id)!;
  },
  async deleteInvestment(id) {
    const list = await this.listInvestments();
    write(k(_userId, "inv"), list.filter((p) => p.id !== id));
  },

  // Recurring rules — same CRUD pattern as the other entity tables.
  // The materialized transactions live in the `tx` table with
  // `recurringRuleId` set; these methods only touch the rules.
  async listRecurringRules() {
    return read<RecurringRule[]>(k(_userId, "recurring"), []);
  },
  async addRecurringRule(r) {
    const list = await this.listRecurringRules();
    const created: RecurringRule = { ...r, id: newId() };
    write(k(_userId, "recurring"), [created, ...list]);
    return created;
  },
  async updateRecurringRule(id, patch) {
    const list = await this.listRecurringRules();
    const next = list.map((r) => (r.id === id ? { ...r, ...patch } : r));
    write(k(_userId, "recurring"), next);
    return next.find((r) => r.id === id)!;
  },
  async deleteRecurringRule(id) {
    const list = await this.listRecurringRules();
    write(k(_userId, "recurring"), list.filter((r) => r.id !== id));
  },
};

// Helper for sample data seeding. Clears and writes a full snapshot.
export function replaceAll(payload: {
  transactions?: Transaction[];
  budgets?: Budget[];
  loans?: Loan[];
  investments?: InvestmentPlan[];
  recurring?: RecurringRule[];
}) {
  if (payload.transactions !== undefined) write(k(_userId, "tx"), payload.transactions);
  if (payload.budgets !== undefined) write(k(_userId, "budgets"), payload.budgets);
  if (payload.loans !== undefined) write(k(_userId, "loans"), payload.loans);
  if (payload.investments !== undefined) write(k(_userId, "inv"), payload.investments);
  if (payload.recurring !== undefined) write(k(_userId, "recurring"), payload.recurring);
}
