-- =====================================================================
-- Mintly — clear all user data
-- Paste this into the Supabase SQL Editor and run it once.
-- It deletes every row in the user-data tables (transactions, budgets,
-- loans, investments, profiles). The auth.users rows are left intact,
-- so the same email can sign back in to a clean account.
--
-- This bypasses RLS because it runs as the postgres role. RLS is still
-- enforced for normal client queries — this script is a one-time admin
-- cleanup, not something the app does.
-- =====================================================================

-- 1. User data tables (delete in any order; they reference profiles via
--    user_id with ON DELETE CASCADE, so profiles should go LAST so the
--    foreign keys can resolve during cascading).
delete from public.investments;
delete from public.loans;
delete from public.budgets;
delete from public.transactions;

-- 2. Profiles — must be last because the others FK on profiles.
delete from public.profiles;

-- 3. Verify everything is empty. The four counts should all be 0.
select
  (select count(*) from public.transactions)  as transactions,
  (select count(*) from public.budgets)       as budgets,
  (select count(*) from public.loans)         as loans,
  (select count(*) from public.investments)   as investments,
  (select count(*) from public.profiles)      as profiles;
