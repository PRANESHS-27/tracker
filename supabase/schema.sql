-- =====================================================================
-- Mintly — Supabase schema
-- Paste this entire file into the Supabase SQL Editor and run it once.
-- It creates the profiles, transactions, budgets, loans, and investments
-- tables with Row Level Security, and an auth trigger that auto-creates
-- a profile row whenever a new user signs up.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. profiles
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  avatar_color text default '#1F9D55',
  currency text default 'INR',
  monthly_income_minor bigint default 0,
  created_at timestamptz default now()
);

alter table public.profiles enable row level security;
create policy "own profile read" on public.profiles
  for select using (auth.uid() = id);
create policy "own profile write" on public.profiles
  for update using (auth.uid() = id);
create policy "own profile insert" on public.profiles
  for insert with check (auth.uid() = id);

-- ---------------------------------------------------------------------
-- 2. Auto-create a profile row when a new user signs up
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data->>'display_name',
      split_part(new.email, '@', 1)
    )
  );
  return new;
end;
$$ language plpgsql security definer;

-- Drop the trigger if it already exists, so re-running this file is safe.
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- 3. transactions
-- ---------------------------------------------------------------------
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  type text not null check (type in ('expense','income')),
  amount bigint not null,            -- minor units (e.g. paise / cents)
  category_id text not null,
  date date not null,
  note text,
  account text
);
create index transactions_user_date_idx
  on public.transactions (user_id, date desc);

-- ---------------------------------------------------------------------
-- 4. budgets
-- ---------------------------------------------------------------------
create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  category_id text not null,
  monthly bigint not null,
  unique(user_id, category_id)
);

-- ---------------------------------------------------------------------
-- 5. loans
-- ---------------------------------------------------------------------
create table public.loans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  name text not null,
  principal bigint not null,
  annual_rate numeric not null,
  tenure_months int not null,
  start_date date not null,
  extra_payment bigint default 0
);

-- ---------------------------------------------------------------------
-- 6. investments
-- ---------------------------------------------------------------------
create table public.investments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  name text not null,
  mode text not null check (mode in ('sip','lumpsum')),
  monthly bigint,
  initial bigint,
  annual_rate numeric not null,
  years int not null,
  step_up_pct numeric,
  inflation_pct numeric
);

-- ---------------------------------------------------------------------
-- 7. recurring_rules — drives the recurring-transactions feature. The
-- materializer (hooks/useData.ts → useRecurringRules) walks the active
-- rules on app load, creates a row in `transactions` for any month the
-- rule hasn't fired in yet, and stamps `last_run_date` on the rule.
-- ---------------------------------------------------------------------
create table public.recurring_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  name text not null,
  type text not null check (type in ('expense','income')),
  amount bigint not null,            -- minor units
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
create index recurring_rules_user_idx
  on public.recurring_rules (user_id, active);

-- Link materialized transactions back to the rule that produced them.
-- Nullable so manual transactions (and pre-migration rows) are unaffected.
alter table public.transactions
  add column recurring_rule_id uuid
    references public.recurring_rules(id) on delete set null;
create index transactions_recurring_rule_idx
  on public.transactions (recurring_rule_id);
-- One transaction per (rule, month). The materializer also dedups in
-- app code; the DB index is a safety net for double-clicks / direct API.
create unique index transactions_recurring_rule_month_uniq
  on public.transactions (recurring_rule_id, date)
  where recurring_rule_id is not null;

-- ---------------------------------------------------------------------
-- 8. Row Level Security for the five data tables
-- ---------------------------------------------------------------------
alter table public.transactions enable row level security;
alter table public.budgets     enable row level security;
alter table public.loans       enable row level security;
alter table public.investments enable row level security;
alter table public.recurring_rules enable row level security;

create policy "own transactions" on public.transactions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own budgets" on public.budgets
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own loans" on public.loans
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own investments" on public.investments
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own recurring_rules" on public.recurring_rules
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
