-- =====================================================================
-- Mintly — Recurring transactions migration
-- Adds a `recurring_rules` table that drives the auto-materialization
-- of monthly transactions (salary, rent, subscriptions, etc.) on
-- app load. The materialized rows live in the regular `transactions`
-- table with `recurring_rule_id` set so they show up alongside manual
-- entries and can be deleted like any other transaction.
--
-- Safe to run on an existing database — uses `if not exists` and
-- only adds a nullable column to transactions.
-- =====================================================================

-- 1. Recurring rules table
create table if not exists public.recurring_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  name text not null,
  type text not null check (type in ('expense','income')),
  amount bigint not null,            -- minor units (e.g. paise / cents)
  category_id text not null,
  account text,
  note text,
  frequency text not null default 'monthly' check (frequency in ('monthly')),
  day_of_month int not null check (day_of_month between 1 and 31),
  start_date date not null,
  end_date date,
  last_run_date date,
  active boolean not null default true,
  created_at timestamptz default now()
);

create index if not exists recurring_rules_user_idx
  on public.recurring_rules (user_id, active);

-- 2. Link materialized transactions back to the rule that produced
-- them. Nullable so existing rows and manual transactions are
-- unaffected. The unique partial index below is what lets the
-- materializer dedup a (rule, month) without a separate query.
alter table public.transactions
  add column if not exists recurring_rule_id uuid
    references public.recurring_rules(id) on delete set null;

create index if not exists transactions_recurring_rule_idx
  on public.transactions (recurring_rule_id);

-- Idempotency: only one transaction per (rule, month) in the DB. The
-- materializer also guards this in app code, but a DB-level unique
-- index protects us from a double-click race or a direct-API misuse.
-- The `date` column is a `date`, so a same-month rule fires once at
-- most.
create unique index if not exists transactions_recurring_rule_month_uniq
  on public.transactions (recurring_rule_id, date)
  where recurring_rule_id is not null;

-- 3. Row Level Security
alter table public.recurring_rules enable row level security;

create policy "own recurring_rules" on public.recurring_rules
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
