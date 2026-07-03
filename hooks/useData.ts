"use client";
import { useEffect, useState, useCallback, useRef, useSyncExternalStore } from "react";
import { format, parseISO } from "date-fns";
import { repo, newId } from "@/lib/repository";
import type { Budget, ID, InvestmentPlan, Loan, RecurringRule, Transaction } from "@/types";
import { applyRule, monthKey, nextOccurrence } from "@/lib/recurring";

// ---------------------------------------------------------------------------
// Per-key in-memory cache + shared store
// ---------------------------------------------------------------------------
// Every `useTransactions()`, `useBudgets()`, etc. call used to create its
// own `useState` for the data, so two components calling the same hook had
// two independent states. Adding a transaction from the inline form on the
// Dashboard updated the form's copy but not the Dashboard's Recent
// Transactions table — the user had to refresh to see it.
//
// Now the data lives in a module-level store keyed by `${activeKey}#${name}`.
// Every hook call subscribes to the SAME store, so an optimistic add from
// any component is visible to every other component immediately. The store
// also keeps the last successfully-read value as a synchronous hydration
// source for the first paint — same as the old `lastKnown` map — so pages
// still show real data before the network/local repo resolves.
//
// `useSyncExternalStore` is React's official primitive for external stores:
// it returns the current snapshot and subscribes to changes. The snapshot
// is referentially stable between updates, so React only re-renders
// subscribers when the data actually changes.
//
// Important: the subscribe + snapshot callbacks passed to
// `useSyncExternalStore` MUST be referentially stable for the lifetime of
// the component, otherwise React detaches + re-attaches the store listener
// on every render. We hoist them out of the component body to guarantee
// that — see `useRepoData` below.

const stores = new Map<string, { value: unknown; listeners: Set<() => void> }>();
let activeKey = "anon";

function getStore(key: string) {
  let s = stores.get(key);
  if (!s) {
    s = { value: undefined, listeners: new Set() };
    stores.set(key, s);
  }
  return s;
}

function getSnapshot<T>(key: string): T | undefined {
  return getStore(key).value as T | undefined;
}

function getServerSnapshot<T>(initial: T): T {
  // During SSR, render with the initial value. The client takes over and
  // hydrates from the real store on mount.
  return initial;
}

function setStoreValue<T>(key: string, value: T) {
  const s = getStore(key);
  // Skip the notification if the value is referentially equal — React
  // would still bail out of the re-render, but we save a function call
  // and a Set iteration on the hot path.
  if (Object.is(s.value, value)) return;
  s.value = value;
  for (const l of s.listeners) l();
}

export function setActiveDataCacheKey(userId: string | null) {
  const newKey = userId ? `u:${userId}` : "anon";
  if (newKey === activeKey) return;
  // Drop any cached entries that belonged to the previous key so they
  // can't accidentally hydrate a different user's session. We don't need
  // to notify — the old keys are unreachable, so no listener can fire.
  for (const k of Array.from(stores.keys())) {
    if (k.startsWith(`${activeKey}#`)) stores.delete(k);
  }
  activeKey = newKey;
}

function useRepoData<T>(name: string, read: () => Promise<T>, initial: T) {
  const key = `${activeKey}#${name}`;

  // Stable subscribe: closure captures `key`, but the function identity
  // changes when `key` changes (e.g. user switch). React's
  // `useSyncExternalStore` uses the subscribe identity to decide whether
  // to re-attach, so we re-attach only on key change, not on every render.
  const subscribe = useCallback(
    (l: () => void) => subscribeStore(key, l),
    [key]
  );

  // Stable snapshot getter: returns the current value or the SSR/initial
  // fallback. Identity is stable as long as `key` + `initial` don't
  // change, which is the case for the entire lifetime of the component.
  const getClient = useCallback(
    () => getSnapshot<T>(key) ?? initial,
    [key, initial]
  );

  // `useSyncExternalStore` returns the current store value (or undefined
  // if never read), and falls back to `initial` for SSR. The first read
  // happens in the effect below; until it resolves, the hook returns
  // `initial`, so pages with no cache see an empty/loading state only on
  // the very first visit.
  const cached = useSyncExternalStore(
    subscribe,
    getClient,
    () => getServerSnapshot(initial)
  );

  // The `read` callback is recreated on every render by the caller
  // (typically `() => repo().listTransactions()`). Capturing it in a ref
  // keeps the effect below from re-firing on every render, which would
  // otherwise wipe out optimistic additions immediately.
  const readRef = useRef(read);
  readRef.current = read;

  // The effect re-runs only when `key` changes (user switch). It seeds
  // the store from the repo on first mount, and re-reads on `fa:change`
  // and cross-tab `storage` events.
  useEffect(() => {
    let cancelled = false;
    const refresh = () => {
      readRef.current().then(
        (v) => {
          if (cancelled) return;
          setStoreValue(key, v);
        },
        () => {
          if (cancelled) return;
          setStoreValue(key, initial);
        }
      );
    };
    refresh();
    const onLocal = () => refresh();
    window.addEventListener("fa:change", onLocal);
    // Cross-tab storage events also trigger a refresh — different users
    // on different tabs each manage their own keys, so this is safe.
    const onStorage = (e: StorageEvent) => {
      if (e.key && e.key.startsWith("fa.")) refresh();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      cancelled = true;
      window.removeEventListener("fa:change", onLocal);
      window.removeEventListener("storage", onStorage);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // `setter` updates the shared store. Components that read via the same
  // hook re-render automatically when the value changes.
  const setData = useCallback(
    (updater: React.SetStateAction<T>) => {
      const current = (getSnapshot<T>(key) ?? initial) as T;
      const next =
        typeof updater === "function"
          ? (updater as (prev: T) => T)(current)
          : updater;
      setStoreValue(key, next);
    },
    [key]
  );

  return [cached as T, setData] as const;
}

// Module-scope subscribe function. Lives outside `useRepoData` so the
// returned arrow isn't re-created on every call. The returned unsubscribe
// closes over the actual store Set entry, so we can splice it back out
// later (the inline-arrow pattern created a new closure per render and
// leaked listener entries that React would have to garbage-collect).
function subscribeStore(key: string, listener: () => void): () => void {
  const s = getStore(key);
  s.listeners.add(listener);
  return () => {
    s.listeners.delete(listener);
  };
}

// Optimistic-mutate helper. Generates a client-side id, splices the new
// item into `setData` immediately so the UI feels instant, and fires the
// real repo write in the background. If the write fails, we revert.
//
// The `insert` function lets each call site control how the new item is
// inserted (e.g. unshift for transactions, replace for budgets).
//
// Returns a Promise that resolves once the write settles. The caller can
// `await` it to show a clear error message when the DB rejects the
// insert (e.g. a missing column from an un-applied migration) — the
// optimistic temp row is always reverted before this resolves, so the
// UI never gets stuck in a half-applied state.
function optimisticAdd<T extends { id: string }>(
  setData: React.Dispatch<React.SetStateAction<T[]>>,
  newItem: () => T,
  write: (item: T) => Promise<T>,
  insert: (list: T[], item: T) => T[]
): Promise<{ ok: boolean; error?: string }> {
  return new Promise((resolve) => {
    const temp: T = { ...newItem(), id: `tmp-${newId()}` };
    setData((prev) => insert(prev, temp));
    write(temp)
      .then((real) => {
        setData((prev) => prev.map((x) => (x.id === temp.id ? real : x)));
        resolve({ ok: true });
      })
      .catch((e) => {
        // eslint-disable-next-line no-console
        console.warn("[useData] optimistic add failed, reverting:", e);
        setData((prev) => prev.filter((x) => x.id !== temp.id));
        const message =
          e && typeof e === "object" && "message" in e
            ? String((e as { message?: unknown }).message)
            : "Write failed";
        resolve({ ok: false, error: message });
      });
  });
}

function optimisticUpdate<T extends { id: string }>(
  setData: React.Dispatch<React.SetStateAction<T[]>>,
  id: string,
  patch: Partial<T>,
  write: (id: string, patch: Partial<T>) => Promise<T>
) {
  let prevSnapshot: T | undefined;
  setData((prev) => {
    prevSnapshot = prev.find((x) => x.id === id);
    return prev.map((x) => (x.id === id ? { ...x, ...patch } : x));
  });
  write(id, patch).catch((e) => {
    // eslint-disable-next-line no-console
    console.warn("[useData] optimistic update failed, reverting:", e);
    if (prevSnapshot) {
      setData((prev) => prev.map((x) => (x.id === id ? prevSnapshot! : x)));
    }
  });
}

function optimisticRemove<T extends { id: string }>(
  setData: React.Dispatch<React.SetStateAction<T[]>>,
  id: string,
  write: (id: string) => Promise<void>
) {
  let prevSnapshot: T | undefined;
  setData((prev) => {
    prevSnapshot = prev.find((x) => x.id === id);
    return prev.filter((x) => x.id !== id);
  });
  write(id).catch((e) => {
    // eslint-disable-next-line no-console
    console.warn("[useData] optimistic remove failed, reverting:", e);
    if (prevSnapshot) {
      setData((prev) => {
        if (prev.some((x) => x.id === id)) return prev;
        return [prevSnapshot!, ...prev];
      });
    }
  });
}

export function useTransactions() {
  const [tx, setTx] = useRepoData<Transaction[]>(
    "transactions",
    () => repo().listTransactions(),
    []
  );
  return {
    data: tx,
    add: (t: Omit<Transaction, "id">) => {
      return optimisticAdd<Transaction>(
        setTx,
        () => ({ ...t } as Transaction),
        // Pass `t` (not the temp item) to the repo so both backends
        // assign a fresh, canonical id. The temp id lives only in the
        // React state until the repo resolves and the swap happens.
        () => repo().addTransaction(t),
        (list, item) => [item, ...list]
      );
    },
    update: (id: string, patch: Partial<Transaction>) => {
      optimisticUpdate<Transaction>(setTx, id, patch, (i, p) =>
        repo().updateTransaction(i, p)
      );
    },
    remove: (id: string) => {
      optimisticRemove<Transaction>(setTx, id, (i) => repo().deleteTransaction(i));
    },
  };
}

export function useBudgets() {
  const [budgets, setBudgets] = useRepoData<Budget[]>(
    "budgets",
    () => repo().listBudgets(),
    []
  );
  return {
    data: budgets,
    set: (categoryId: string, monthly: number) => {
      // Optimistic upsert: if a budget exists for this category, update it;
      // otherwise add. Mirrors the Supabase upsert behavior.
      setBudgets((prev) => {
        const existing = prev.find((b) => b.categoryId === categoryId);
        if (existing) {
          return prev.map((b) =>
            b.id === existing.id ? { ...b, monthly } : b
          );
        }
        return [...prev, { id: `tmp-${newId()}`, categoryId, monthly }];
      });
      repo()
        .setBudget(categoryId, monthly)
        .then((saved) => {
          setBudgets((prev) => {
            const without = prev.filter(
              (b) => b.categoryId !== saved.categoryId
            );
            return [...without, saved];
          });
        })
        .catch((e) => {
          // eslint-disable-next-line no-console
          console.warn("[useData] optimistic setBudget failed:", e);
          // Force a re-read from the repo on next event to converge.
          window.dispatchEvent(new Event("fa:change"));
        });
    },
    remove: (id: string) => {
      optimisticRemove<Budget>(setBudgets, id, (i) => repo().deleteBudget(i));
    },
  };
}

export function useLoans() {
  const [loans, setLoans] = useRepoData<Loan[]>(
    "loans",
    () => repo().listLoans(),
    []
  );
  // `useTransactions` is called here so that the "mark paid" action can
  // append a linked transaction into the shared transactions store. The
  // `useSyncExternalStore` shared store means every component subscribed
  // to `useTransactions` (Dashboard's Recent Transactions table, the
  // transactions page, the analytics, etc.) re-renders the moment we
  // splice the new row in.
  const tx = useTransactions();
  return {
    data: loans,
    add: (l: Omit<Loan, "id">) => {
      optimisticAdd<Loan>(
        setLoans,
        () => ({ ...l } as Loan),
        () => repo().addLoan(l),
        (list, item) => [item, ...list]
      );
    },
    update: (id: string, patch: Partial<Loan>) => {
      optimisticUpdate<Loan>(setLoans, id, patch, (i, p) =>
        repo().updateLoan(i, p)
      );
    },
    remove: (id: string) => {
      optimisticRemove<Loan>(setLoans, id, (i) => repo().deleteLoan(i));
    },
    // Mark a single EMI month as paid. Builds an expense transaction
    // linked to the loan (so it shows up in cash flow / spending /
    // budgets) and inserts it via the standard optimistic path. The
    // loan is the source of truth for "is this month paid?" — a second
    // call with the same (loanId, monthIndex) is a no-op even if the
    // linked transaction was deleted out of band, because we re-check
    // the live store before inserting.
    markPaid: (
      loanId: ID,
      monthIndex: number,
      amount: number,
      date: string,
      loanName: string
    ) => {
      const exists = tx.data.some(
        (t) => t.loanId === loanId && t.loanMonthIndex === monthIndex
      );
      if (exists) return Promise.resolve({ ok: true });
      const note = `${loanName} EMI — ${format(parseISO(date), "MMM yyyy")}`;
      return tx.add({
        type: "expense",
        amount,
        categoryId: "emi",
        date,
        note,
        loanId,
        loanMonthIndex: monthIndex,
      });
    },
    // Unmark a paid EMI month. Finds the linked transaction by
    // (loanId, monthIndex) and removes it. We intentionally do NOT
    // touch the loan row itself — the paid-month set is implicit in
    // the transactions, so deleting the row is the unmark.
    //
    // Design note: deleting a linked transaction from the transactions
    // page does NOT unpay the loan month (the loan's paid-month set
    // is just a derived view; the transactions list is the data). To
    // unpay a month, use this action on the loans page.
    unmarkPaid: (loanId: ID, monthIndex: number) => {
      const linked = tx.data.find(
        (t) => t.loanId === loanId && t.loanMonthIndex === monthIndex
      );
      if (linked) tx.remove(linked.id);
    },
    // Clear EVERY paid-EMI transaction linked to this loan. Used as a
    // "Reset paid months" escape hatch when the schedule and the data
    // have drifted out of sync (e.g. leftover rows from before the
    // feature existed, or a click-storm that filled the schedule by
    // accident). The loan row itself is untouched — the paid-month
    // set is fully derived from the transactions, so wiping those
    // rows is the only state to reset.
    unmarkAllPaid: (loanId: ID) => {
      const linked = tx.data.filter(
        (t) => t.loanId === loanId && t.loanMonthIndex != null
      );
      for (const t of linked) tx.remove(t.id);
    },
  };
}

export function useInvestments() {
  const [plans, setInvestments] = useRepoData<InvestmentPlan[]>(
    "investments",
    () => repo().listInvestments(),
    []
  );
  return {
    data: plans,
    add: (p: Omit<InvestmentPlan, "id">) => {
      optimisticAdd<InvestmentPlan>(
        setInvestments,
        () => ({ ...p } as InvestmentPlan),
        () => repo().addInvestment(p),
        (list, item) => [item, ...list]
      );
    },
    update: (id: string, patch: Partial<InvestmentPlan>) => {
      optimisticUpdate<InvestmentPlan>(setInvestments, id, patch, (i, p) =>
        repo().updateInvestment(i, p)
      );
    },
    remove: (id: string) => {
      optimisticRemove<InvestmentPlan>(setInvestments, id, (i) =>
        repo().deleteInvestment(i)
      );
    },
  };
}

// ---------------------------------------------------------------------------
// Recurring rules
// ---------------------------------------------------------------------------
// The "rules" themselves live in their own table; the materialized
// transactions they produce live in the regular `transactions` table
// with `recurringRuleId` stamped so the UI can group them and the DB
// can dedup them.
//
// The materializer runs on every `useRecurringRules` mount. It walks
// the active rules, computes the next occurrence at or after the rule's
// `lastRunDate` (or `startDate` for never-run rules), and inserts a
// transaction for it. The in-app dedup uses (ruleId, yyyy-MM) and the
// DB has a unique partial index on (recurring_rule_id, date) for the
// same purpose, so re-running the materializer is safe and idempotent.
export function useRecurringRules() {
  const [rules, setRules] = useRepoData<RecurringRule[]>(
    "recurring",
    () => repo().listRecurringRules(),
    []
  );
  // We also need the live transactions list so the dedup check and the
  // optimistic insert both see the freshest data. The shared store means
  // any tx.add made here propagates to every other component.
  const tx = useTransactions();

  // The materializer. Exposed on the hook so the caller can run it
  // manually (e.g. a "Run now" button in the UI), but also fires
  // automatically once on mount.
  const runDue = useCallback(
    async (ref: Date = new Date()): Promise<{ created: number; skipped: number }> => {
      const list = await repo().listRecurringRules();
      let created = 0;
      let skipped = 0;
      for (const rule of list) {
        if (!rule.active) continue;
        const lastRun = rule.lastRunDate ? parseISO(rule.lastRunDate) : null;
        // Search from one day after the last run so we don't try to
        // re-materialize the same month. For never-run rules we start
        // at startDate, which is the earliest the rule could fire.
        const searchFrom = lastRun
          ? new Date(lastRun.getTime() + 24 * 60 * 60 * 1000)
          : parseISO(rule.startDate);
        const next = nextOccurrence(rule, searchFrom);
        if (!next || next > ref) {
          skipped++;
          continue;
        }
        const key = monthKey(next);
        // In-app dedup: a transaction for (rule, month) already exists
        // (perhaps the user already paid it manually this month and
        // stamped the rule? unlikely, but guard anyway). The DB unique
        // index catches this too, but checking here saves a round-trip.
        const exists = tx.data.some(
          (t) => t.recurringRuleId === rule.id && t.date.startsWith(key)
        );
        if (exists) {
          await repo().updateRecurringRule(rule.id, {
            lastRunDate: format(next, "yyyy-MM-dd"),
          });
          // Keep the local store in sync with the stamped lastRunDate
          // so a re-mount of this hook doesn't re-fire.
          setRules((prev) =>
            prev.map((r) =>
              r.id === rule.id
                ? { ...r, lastRunDate: format(next, "yyyy-MM-dd") }
                : r
            )
          );
          skipped++;
          continue;
        }
        const body = applyRule(rule, next);
        const result = await tx.add(body);
        if (result.ok) {
          const stamped = format(next, "yyyy-MM-dd");
          await repo().updateRecurringRule(rule.id, { lastRunDate: stamped });
          setRules((prev) =>
            prev.map((r) =>
              r.id === rule.id ? { ...r, lastRunDate: stamped } : r
            )
          );
          created++;
        } else {
          skipped++;
        }
      }
      if (created > 0) {
        // Tell any other listeners (charts, budgets) to refresh.
        window.dispatchEvent(new Event("fa:change"));
      }
      return { created, skipped };
    },
    [tx, setRules]
  );

  // Run the materializer once on mount. Captured in a ref so the
  // dependency doesn't cause a re-fire on every parent render.
  const runOnceRef = useRef(false);
  useEffect(() => {
    if (runOnceRef.current) return;
    runOnceRef.current = true;
    // Fire-and-forget. The shared stores update reactively as
    // transactions are inserted, so the user sees the new rows appear
    // without a reload.
    runDue().catch((e) => {
      // eslint-disable-next-line no-console
      console.warn("[useData] recurring materializer failed:", e);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    data: rules,
    add: (r: Omit<RecurringRule, "id">) => {
      return optimisticAdd<RecurringRule>(
        setRules,
        () => ({ ...r } as RecurringRule),
        () => repo().addRecurringRule(r),
        (list, item) => [...list, item]
      );
    },
    update: (id: string, patch: Partial<RecurringRule>) => {
      optimisticUpdate<RecurringRule>(setRules, id, patch, (i, p) =>
        repo().updateRecurringRule(i, p)
      );
    },
    remove: (id: string) => {
      optimisticRemove<RecurringRule>(setRules, id, (i) =>
        repo().deleteRecurringRule(i)
      );
    },
    runDue,
  };
}
