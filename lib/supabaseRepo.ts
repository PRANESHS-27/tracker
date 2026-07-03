"use client";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Budget, ID, InvestmentPlan, Loan, RecurringRule, Transaction } from "@/types";
import type { Repository } from "./repository";
import { getSupabaseBrowser } from "./supabaseClient";

// Snake_case row shapes that match the Supabase tables.
type TxRow = {
  id: string;
  type: "expense" | "income";
  amount: number;
  category_id: string;
  date: string;
  note: string | null;
  account: string | null;
  // The dedicated `loan_id` / `loan_month_index` columns are only set
  // when the user has applied `supabase/migration-emi-tracking.sql`.
  // Until then we encode the link in the `note` field and these stay
  // null on every row. The fields are still typed here so the
  // post-migration path keeps working when a row that WAS written via
  // the dedicated columns (or by hand) round-trips through txFromRow.
  loan_id?: string | null;
  loan_month_index?: number | null;
};
type BudgetRow = { id: string; category_id: string; monthly: number };
type LoanRow = {
  id: string;
  name: string;
  principal: number;
  annual_rate: number;
  tenure_months: number;
  start_date: string;
  extra_payment: number | null;
};
type InvRow = {
  id: string;
  name: string;
  mode: "sip" | "lumpsum";
  monthly: number | null;
  initial: number | null;
  annual_rate: number;
  years: number;
  step_up_pct: number | null;
  inflation_pct: number | null;
};
// Recurring rules. Mirrors the `recurring_rules` table created by
// supabase/migration-recurring-rules.sql. Optional fields (end_date,
// last_run_date, account) are nullable in the schema; we keep them
// optional on the row type to match.
type RuleRow = {
  id: string;
  name: string;
  type: "expense" | "income";
  amount: number;
  category_id: string;
  account: string | null;
  note: string | null;
  frequency: "monthly";
  day_of_month: number;
  start_date: string;
  end_date: string | null;
  last_run_date: string | null;
  active: boolean;
};

// Marker suffix on a transaction's `note` that encodes the link back to
// a loan's EMI month. We need this because the `loan_id` and
// `loan_month_index` columns aren't on the transactions table yet, and
// the user hasn't applied the migration. By encoding the link in the
// note we keep the data correct in-app (and in the DB) without needing
// a schema change. Once the migration is run, the dedicated columns
// will take over and the marker is no longer written.
//
// Format: ` [fa-loan:<uuid>,m:<n>]` appended to the user-facing note.
const LOAN_LINK_RE = / \[fa-loan:([0-9a-f-]{36}),m:(\d+)\]\s*$/i;

function splitLoanLink(note: string | null | undefined): {
  note: string | undefined;
  loanId: string | undefined;
  loanMonthIndex: number | undefined;
} {
  if (!note) return { note: undefined, loanId: undefined, loanMonthIndex: undefined };
  const match = note.match(LOAN_LINK_RE);
  if (!match) return { note, loanId: undefined, loanMonthIndex: undefined };
  return {
    note: note.slice(0, match.index).trimEnd() || undefined,
    loanId: match[1],
    loanMonthIndex: Number(match[2]),
  };
}

function attachLoanLink(
  note: string | undefined,
  loanId: string | undefined,
  loanMonthIndex: number | undefined
): string | null {
  const userNote = note ?? "";
  if (loanId && loanMonthIndex != null) {
    // Avoid double-encoding: strip any existing marker first.
    const stripped = userNote.replace(LOAN_LINK_RE, "").trimEnd();
    return `${stripped} [fa-loan:${loanId},m:${loanMonthIndex}]`;
  }
  // No link — also strip any stale marker (in case the link was removed
  // in the UI but the row is being re-saved).
  return userNote.replace(LOAN_LINK_RE, "").trimEnd() || null;
}

function txFromRow(r: TxRow): Transaction {
  const { note, loanId, loanMonthIndex } = splitLoanLink(r.note);
  return {
    id: r.id,
    type: r.type,
    amount: r.amount,
    categoryId: r.category_id,
    date: r.date,
    note,
    account: (r.account as Transaction["account"]) ?? undefined,
    // Prefer the dedicated columns if the migration has been applied
    // (the marker would be absent in that case — splitLoanLink returns
    // undefined for both, and the columns take over).
    loanId: loanId ?? r.loan_id ?? undefined,
    loanMonthIndex: loanMonthIndex ?? r.loan_month_index ?? undefined,
  };
}

function txToRow(t: Omit<Transaction, "id">): Omit<TxRow, "id"> {
  return {
    type: t.type,
    amount: t.amount,
    category_id: t.categoryId,
    date: t.date,
    // Encode any loan link inside the note so we don't depend on the
    // dedicated columns existing. The dedicated `loan_id` /
    // `loan_month_index` columns on the row are intentionally NOT set
    // here — the user hasn't run `supabase/migration-emi-tracking.sql`
    // yet, and writing those keys would make PostgREST reject the row
    // with "column does not exist". Once the migration is applied, we
    // can flip this back to set them in parallel; the note marker is
    // harmless extra data either way.
    note: attachLoanLink(t.note, t.loanId, t.loanMonthIndex),
    account: t.account ?? null,
  };
}

function budgetFromRow(r: BudgetRow): Budget {
  return { id: r.id, categoryId: r.category_id, monthly: r.monthly };
}

function loanFromRow(r: LoanRow): Loan {
  return {
    id: r.id,
    name: r.name,
    principal: r.principal,
    annualRate: Number(r.annual_rate),
    tenureMonths: r.tenure_months,
    startDate: r.start_date,
    extraPayment: r.extra_payment ?? undefined,
  };
}

function loanToRow(l: Omit<Loan, "id">): Omit<LoanRow, "id"> {
  return {
    name: l.name,
    principal: l.principal,
    annual_rate: l.annualRate,
    tenure_months: l.tenureMonths,
    start_date: l.startDate,
    extra_payment: l.extraPayment ?? 0,
  };
}

function invFromRow(r: InvRow): InvestmentPlan {
  return {
    id: r.id,
    name: r.name,
    mode: r.mode,
    monthly: r.monthly ?? undefined,
    initial: r.initial ?? undefined,
    annualRate: Number(r.annual_rate),
    years: r.years,
    stepUpPct: r.step_up_pct ?? undefined,
    inflationPct: r.inflation_pct ?? undefined,
  };
}

function invToRow(p: Omit<InvestmentPlan, "id">): Omit<InvRow, "id"> {
  return {
    name: p.name,
    mode: p.mode,
    monthly: p.monthly ?? null,
    initial: p.initial ?? null,
    annual_rate: p.annualRate,
    years: p.years,
    step_up_pct: p.stepUpPct ?? null,
    inflation_pct: p.inflationPct ?? null,
  };
}

function ruleFromRow(r: RuleRow): RecurringRule {
  return {
    id: r.id,
    name: r.name,
    type: r.type,
    amount: r.amount,
    categoryId: r.category_id,
    account: (r.account as RecurringRule["account"]) ?? undefined,
    note: r.note ?? undefined,
    frequency: r.frequency,
    dayOfMonth: r.day_of_month,
    startDate: r.start_date,
    endDate: r.end_date ?? undefined,
    lastRunDate: r.last_run_date ?? undefined,
    active: r.active,
  };
}

function ruleToRow(r: Omit<RecurringRule, "id">): Omit<RuleRow, "id"> {
  return {
    name: r.name,
    type: r.type,
    amount: r.amount,
    category_id: r.categoryId,
    account: r.account ?? null,
    note: r.note ?? null,
    frequency: r.frequency,
    day_of_month: r.dayOfMonth,
    start_date: r.startDate,
    end_date: r.endDate ?? null,
    last_run_date: r.lastRunDate ?? null,
    active: r.active,
  };
}

export function makeSupabaseRepo(client: SupabaseClient): Repository {
  return {
    // Transactions
    async listTransactions() {
      const { data, error } = await client
        .from("transactions")
        .select("*")
        .order("date", { ascending: false });
      if (error) throw error;
      return (data as TxRow[]).map(txFromRow);
    },
    async addTransaction(t) {
      const { data: { user } } = await client.auth.getUser();
      if (!user) throw new Error("Not signed in");
      const { data, error } = await client
        .from("transactions")
        .insert({ ...txToRow(t), user_id: user.id })
        .select("*")
        .single();
      if (error || !data) throw error ?? new Error("Insert failed");
      return txFromRow(data as TxRow);
    },
    async updateTransaction(id, patch) {
      const update: Record<string, unknown> = {};
      if (patch.type !== undefined) update.type = patch.type;
      if (patch.amount !== undefined) update.amount = patch.amount;
      if (patch.categoryId !== undefined) update.category_id = patch.categoryId;
      if (patch.date !== undefined) update.date = patch.date;
      if (patch.note !== undefined) {
        // Re-encode the loan link marker if a new link is being set on
        // an existing row, or strip the old marker if the link is being
        // cleared. attachLoanLink handles both paths.
        const newLoanId = "loanId" in patch ? patch.loanId : undefined;
        const newMonth = "loanMonthIndex" in patch ? patch.loanMonthIndex : undefined;
        update.note = attachLoanLink(patch.note, newLoanId, newMonth);
      }
      if (patch.account !== undefined) update.account = patch.account ?? null;
      // Don't write `loan_id` / `loan_month_index` columns — they don't
      // exist yet. The link lives in the note.
      const { data, error } = await client
        .from("transactions")
        .update(update)
        .eq("id", id)
        .select("*")
        .single();
      if (error || !data) throw error ?? new Error("Update failed");
      return txFromRow(data as TxRow);
    },
    async deleteTransaction(id) {
      const { error } = await client.from("transactions").delete().eq("id", id);
      if (error) throw error;
    },

    // Budgets
    async listBudgets() {
      const { data, error } = await client.from("budgets").select("*");
      if (error) throw error;
      return (data as BudgetRow[]).map(budgetFromRow);
    },
    async setBudget(categoryId, monthly) {
      // Upsert keyed on (user_id, category_id) — the unique index we created.
      const { data: { user } } = await client.auth.getUser();
      if (!user) throw new Error("Not signed in");
      const { data, error } = await client
        .from("budgets")
        .upsert(
          { user_id: user.id, category_id: categoryId, monthly },
          { onConflict: "user_id,category_id" }
        )
        .select("*")
        .single();
      if (error || !data) throw error ?? new Error("Upsert failed");
      return budgetFromRow(data as BudgetRow);
    },
    async deleteBudget(id) {
      const { error } = await client.from("budgets").delete().eq("id", id);
      if (error) throw error;
    },

    // Loans
    async listLoans() {
      const { data, error } = await client.from("loans").select("*");
      if (error) throw error;
      return (data as LoanRow[]).map(loanFromRow);
    },
    async addLoan(l) {
      const { data: { user } } = await client.auth.getUser();
      if (!user) throw new Error("Not signed in");
      const { data, error } = await client
        .from("loans")
        .insert({ ...loanToRow(l), user_id: user.id })
        .select("*")
        .single();
      if (error || !data) throw error ?? new Error("Insert failed");
      return loanFromRow(data as LoanRow);
    },
    async updateLoan(id, patch) {
      const base = loanToRow({
        name: "",
        principal: 0,
        annualRate: 0,
        tenureMonths: 0,
        startDate: "1970-01-01",
        ...patch,
      });
      const update: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(base)) {
        if (v !== null && v !== undefined && v !== "" && v !== 0) update[k] = v;
      }
      // Always re-apply these so explicit nulls clear the column.
      if (patch.extraPayment !== undefined) update.extra_payment = patch.extraPayment ?? 0;
      if (patch.name !== undefined) update.name = patch.name;
      const { data, error } = await client
        .from("loans")
        .update(update)
        .eq("id", id)
        .select("*")
        .single();
      if (error || !data) throw error ?? new Error("Update failed");
      return loanFromRow(data as LoanRow);
    },
    async deleteLoan(id) {
      const { error } = await client.from("loans").delete().eq("id", id);
      if (error) throw error;
    },

    // Investments
    async listInvestments() {
      const { data, error } = await client.from("investments").select("*");
      if (error) throw error;
      return (data as InvRow[]).map(invFromRow);
    },
    async addInvestment(p) {
      const { data: { user } } = await client.auth.getUser();
      if (!user) throw new Error("Not signed in");
      const { data, error } = await client
        .from("investments")
        .insert({ ...invToRow(p), user_id: user.id })
        .select("*")
        .single();
      if (error || !data) throw error ?? new Error("Insert failed");
      return invFromRow(data as InvRow);
    },
    async updateInvestment(id, patch) {
      const update: Record<string, unknown> = {};
      if (patch.name !== undefined) update.name = patch.name;
      if (patch.mode !== undefined) update.mode = patch.mode;
      if (patch.monthly !== undefined) update.monthly = patch.monthly ?? null;
      if (patch.initial !== undefined) update.initial = patch.initial ?? null;
      if (patch.annualRate !== undefined) update.annual_rate = patch.annualRate;
      if (patch.years !== undefined) update.years = patch.years;
      if (patch.stepUpPct !== undefined) update.step_up_pct = patch.stepUpPct ?? null;
      if (patch.inflationPct !== undefined) update.inflation_pct = patch.inflationPct ?? null;
      const { data, error } = await client
        .from("investments")
        .update(update)
        .eq("id", id)
        .select("*")
        .single();
      if (error || !data) throw error ?? new Error("Update failed");
      return invFromRow(data as InvRow);
    },
    async deleteInvestment(id) {
      const { error } = await client.from("investments").delete().eq("id", id);
      if (error) throw error;
    },

    // Recurring rules — same CRUD pattern as the other entity tables.
    // Requires `supabase/migration-recurring-rules.sql` to be applied.
    async listRecurringRules() {
      const { data, error } = await client
        .from("recurring_rules")
        .select("*")
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data as RuleRow[]).map(ruleFromRow);
    },
    async addRecurringRule(r) {
      const { data: { user } } = await client.auth.getUser();
      if (!user) throw new Error("Not signed in");
      const { data, error } = await client
        .from("recurring_rules")
        .insert({ ...ruleToRow(r), user_id: user.id })
        .select("*")
        .single();
      if (error || !data) throw error ?? new Error("Insert failed");
      return ruleFromRow(data as RuleRow);
    },
    async updateRecurringRule(id, patch) {
      const update: Record<string, unknown> = {};
      if (patch.name !== undefined) update.name = patch.name;
      if (patch.type !== undefined) update.type = patch.type;
      if (patch.amount !== undefined) update.amount = patch.amount;
      if (patch.categoryId !== undefined) update.category_id = patch.categoryId;
      if (patch.account !== undefined) update.account = patch.account ?? null;
      if (patch.note !== undefined) update.note = patch.note ?? null;
      if (patch.frequency !== undefined) update.frequency = patch.frequency;
      if (patch.dayOfMonth !== undefined) update.day_of_month = patch.dayOfMonth;
      if (patch.startDate !== undefined) update.start_date = patch.startDate;
      if (patch.endDate !== undefined) update.end_date = patch.endDate ?? null;
      if (patch.lastRunDate !== undefined) update.last_run_date = patch.lastRunDate ?? null;
      if (patch.active !== undefined) update.active = patch.active;
      const { data, error } = await client
        .from("recurring_rules")
        .update(update)
        .eq("id", id)
        .select("*")
        .single();
      if (error || !data) throw error ?? new Error("Update failed");
      return ruleFromRow(data as RuleRow);
    },
    async deleteRecurringRule(id) {
      const { error } = await client.from("recurring_rules").delete().eq("id", id);
      if (error) throw error;
    },
  };
}

let _repo: Repository | null = null;

// Lazy accessor — only constructs the repo when Supabase is configured and
// the user is signed in. The caller must check the return value.
export function trySupabaseRepo(): Repository | null {
  if (_repo) return _repo;
  try {
    const client = getSupabaseBrowser();
    _repo = makeSupabaseRepo(client);
    return _repo;
  } catch {
    return null;
  }
}

export function resetSupabaseRepo() {
  _repo = null;
}
