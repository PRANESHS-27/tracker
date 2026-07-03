// Shared domain types. Money is stored in MINOR UNITS (e.g. paise/cents) as
// integers to avoid floating-point drift. Helpers in lib/money.ts do the math.

export type ID = string;

export type Category = {
  id: ID;
  name: string;
  icon: string;       // lucide-react icon name
  color: string;      // hex
  type: "expense" | "income";
};

export type Transaction = {
  id: ID;
  type: "expense" | "income";
  amount: number;     // minor units
  categoryId: ID;
  date: string;       // ISO yyyy-MM-dd
  note?: string;
  account?: "cash" | "card" | "bank" | "wallet";
  // Set when this transaction is an EMI payment for a loan. The loan row
  // is the source of truth for "is this month paid?" — deleting the
  // transaction does NOT unpay the month (the schedule on the loans page
  // remains correct). Unmarking a paid month via the schedule WILL delete
  // this transaction. See hooks/useData.ts → useLoans.markPaid/unmarkPaid.
  loanId?: ID;
  loanMonthIndex?: number; // 1-based
  // Set when this transaction was materialized by a recurring rule
  // (see lib/recurring.ts and useRecurringRules in hooks/useData.ts).
  // Lets us dedup a run in the same month (recurringRuleId + yyyy-MM)
  // and lets the user trace a transaction back to its rule.
  recurringRuleId?: ID;
};

/* ---------------------------------------------------------------------------
 * RecurringRule
 * ---------------------------------------------------------------------------
 * A "rule" the user wants the app to materialize on a schedule. For v1
 * we only ship `frequency: "monthly"`, but the type is a string union
 * (not a literal) so a future weekly/yearly mode is a 1-line change.
 *
 * The schedule is computed from `startDate` and `dayOfMonth`. The
 * `lastRunDate` field tracks which month has already been materialized
 * so re-running the materializer (e.g. on every app load) is a no-op.
 *
 * Money: amount is in MINOR UNITS, like Transaction.amount. The form
 * converts to major units on the way in.
 * ---------------------------------------------------------------------------
 */
export type RecurringRule = {
  id: ID;
  name: string;
  type: "expense" | "income";
  amount: number;            // minor units
  categoryId: ID;
  account?: "cash" | "card" | "bank" | "wallet";
  note?: string;
  frequency: "monthly";
  /** Day of the month the rule should fire on (1-31). Clamped to the
   * last day of shorter months — e.g. dayOfMonth=31 in Feb becomes 28/29. */
  dayOfMonth: number;
  /** ISO yyyy-MM-dd. The first month the rule COULD fire in. */
  startDate: string;
  /** Optional ISO yyyy-MM-dd. After this date the rule never fires. */
  endDate?: string;
  /** ISO yyyy-MM-dd of the LAST occurrence the materializer created.
   * On the next run, the materializer walks forward from the day AFTER
   * this to find the next occurrence to create. */
  lastRunDate?: string;
  /** Pause toggle. Inactive rules are kept (so the user can re-enable)
   * but the materializer skips them. */
  active: boolean;
};

export type Budget = {
  id: ID;
  categoryId: ID;
  monthly: number;    // minor units
};

export type Loan = {
  id: ID;
  name: string;
  principal: number;       // minor units
  annualRate: number;      // %, e.g. 8.5
  tenureMonths: number;
  startDate: string;       // ISO
  extraPayment?: number;   // minor units, applied monthly on top of EMI
};

export type InvestmentPlan = {
  id: ID;
  name: string;
  mode: "sip" | "lumpsum";
  monthly?: number;        // SIP
  initial?: number;        // lumpsum
  annualRate: number;      // %
  years: number;
  stepUpPct?: number;      // annual SIP step-up %
  inflationPct?: number;   // for real-value projection
};

export type CurrencyCode = "INR" | "USD" | "EUR" | "GBP";

export type UserProfile = {
  id: ID;
  email: string;
  displayName: string;
  avatarColor: string;     // hex
  currency: CurrencyCode;
  monthlyIncomeMinor: number;
};
