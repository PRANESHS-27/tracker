import {
  addMonths,
  format,
  isAfter,
  isBefore,
  lastDayOfMonth,
  parseISO,
  setDate,
} from "date-fns";
import type { RecurringRule, Transaction } from "@/types";

// Day-of-month clamping. A rule with dayOfMonth: 31 must still fire in
// February (on the 28th or 29th). We compute the safe day per month
// instead of storing a separate "last day" flag.
export function dayInMonth(year: number, month0: number, dayOfMonth: number): number {
  return Math.min(dayOfMonth, lastDayOfMonth(new Date(year, month0, 1)).getDate());
}

// Next occurrence of `rule` at or after `from`. Returns null if the
// rule's endDate has already passed.
export function nextOccurrence(rule: RecurringRule, from: Date): Date | null {
  if (rule.frequency !== "monthly") return null;
  const end = rule.endDate ? parseISO(rule.endDate) : null;
  if (end && isBefore(end, from)) return null;

  let cursor = parseISO(rule.startDate);
  // Walk forward until we land on or after `from`.
  while (isBefore(cursor, from)) cursor = addMonths(cursor, 1);
  return setDate(
    cursor,
    dayInMonth(cursor.getFullYear(), cursor.getMonth(), rule.dayOfMonth)
  );
}

// All occurrences of `rule` in the half-open window [from, to). Used
// by the materializer when backfilling a rule that was paused or
// created late.
export function occurrencesBetween(
  rule: RecurringRule,
  from: Date,
  to: Date
): Date[] {
  if (rule.frequency !== "monthly") return [];
  if (!isBefore(from, to)) return [];

  const end = rule.endDate ? parseISO(rule.endDate) : null;
  const startCursor = parseISO(rule.startDate);
  if (end && isBefore(end, from)) return [];

  // Begin at the first occurrence at or after `from`.
  let cursor = startCursor;
  while (isBefore(cursor, from)) cursor = addMonths(cursor, 1);
  cursor = setDate(
    cursor,
    dayInMonth(cursor.getFullYear(), cursor.getMonth(), rule.dayOfMonth)
  );

  const out: Date[] = [];
  while (isBefore(cursor, to)) {
    if (end && isAfter(cursor, end)) break;
    out.push(cursor);
    cursor = addMonths(cursor, 1);
    cursor = setDate(
      cursor,
      dayInMonth(cursor.getFullYear(), cursor.getMonth(), rule.dayOfMonth)
    );
  }
  return out;
}

// Turn a (rule, date) pair into a Transaction body — no id, ready for
// the materializer to hand to `repo().addTransaction(...)`. The
// `recurringRuleId` is stamped so the UI can trace the row back to
// the rule and so the (ruleId, month) DB unique index can dedup.
export function applyRule(
  rule: RecurringRule,
  date: Date
): Omit<Transaction, "id"> {
  return {
    type: rule.type,
    amount: rule.amount,
    categoryId: rule.categoryId,
    account: rule.account,
    note: rule.note,
    date: format(date, "yyyy-MM-dd"),
    recurringRuleId: rule.id,
  };
}

// YYYY-MM key for dedup. The DB unique index uses the full date
// (which is already same-month for monthly rules), so this is mainly
// for the in-app dedup check that runs before the INSERT.
export function monthKey(date: Date): string {
  return format(date, "yyyy-MM");
}
