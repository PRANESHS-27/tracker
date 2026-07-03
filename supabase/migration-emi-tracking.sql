-- =====================================================================
-- Mintly — Per-EMI payment tracking migration
-- Add loan_id / loan_month_index to transactions so an EMI payment
-- created from the loans page can be linked back to its source loan.
-- Safe to run on an existing database — all columns are nullable, so
-- existing rows are unaffected.
-- =====================================================================

alter table public.transactions
  add column if not exists loan_id uuid references public.loans(id) on delete set null,
  add column if not exists loan_month_index int;

create index if not exists transactions_loan_id_idx
  on public.transactions (loan_id);

-- Idempotency: only one transaction per (loan, month). The markPaid
-- action also guards this in app code, but a DB-level unique index
-- protects us from a double-click race or a direct-API misuse.
create unique index if not exists transactions_loan_month_uniq
  on public.transactions (loan_id, loan_month_index)
  where loan_id is not null;
