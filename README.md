# Mintly — Personal Finance Web App

A modern, white + money-green personal finance dashboard with **live** spending
analytics, a **loan manager** with amortization, an **investment planner** with
SIP and lump-sum projections, and a **Groq-powered AI summary** on the Insights
page. Now with **Supabase auth** so you can sign in, sync across devices, and
keep your data in your own cloud database.

## Stack

- Next.js 14 (App Router) + TypeScript
- Tailwind CSS (money-green palette)
- Recharts (charts)
- lucide-react (icons)
- date-fns (dates)
- **Supabase** (`@supabase/ssr` + `@supabase/supabase-js`) for auth + Postgres
- **Groq** (`llama-3.1-8b-instant`) for the AI summary — server-side only

## Features

- **Auth** — email + password sign-up / sign-in via Supabase. RLS keeps each
  user's data isolated.
- **Profile** — display name, avatar color, default currency, monthly income,
  sign out, and delete account.
- **Dashboard** — KPIs, spending-by-category donut, monthly trend, quick-add.
- **Transactions** — full list with search, type, category filters; live totals.
- **Budgets** — per-category monthly limits with live progress bars and overspend warnings.
- **Loans** — live EMI as you type, full amortization chart + table, "what if I pay extra?" savings.
- **Investments** — SIP and lump-sum with step-up, inflation-adjusted real value, growth chart.
- **Insights** — local smart analysis (trends, anomalies, recurring) plus a Groq AI summary.

## Getting started

You need **Node.js 18.17+** installed (https://nodejs.org). Verify with `node -v`.

```bash
cd finance-app
npm install
cp .env.example .env.local
# Edit .env.local and fill in:
#   GROQ_API_KEY=gsk_...
#   NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
#   NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
#   SUPABASE_SERVICE_ROLE_KEY=eyJ...
npm run dev
```

Open <http://localhost:3000>. If Supabase env vars are missing you'll still
be able to sign in (in **local mode** — data stays in this browser only). To
get real cross-device sync and account-based data, set up Supabase (below).

## Supabase setup (one-time, ~5 minutes)

1. **Create a free project** at <https://supabase.com/dashboard>.
2. Open **SQL Editor** in the Supabase dashboard, paste the SQL block from
   `supabase/schema.sql` in this folder, and run it. It creates the
   `profiles`, `transactions`, `budgets`, `loans`, and `investments` tables
   with Row Level Security enabled.
3. In **Project Settings → API**, copy:
   - `URL` → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon` key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` key → `SUPABASE_SERVICE_ROLE_KEY` (keep this secret)
4. In **Authentication → Providers**, leave Email on (default). You can also
   turn on Google — see the "Google sign-in" section below.
5. Restart the dev server: `npm run dev`.

### Optional: disable email confirmation

By default Supabase requires new users to click a confirmation link before
they can sign in. To skip that during local development:

- **Authentication → Providers → Email → Confirm email → toggle off.**

### Google sign-in

The login and signup pages have a **"Continue with Google"** button wired up.
The button calls `supabase.auth.signInWithOAuth({ provider: "google" })` and
the browser is bounced through Google's consent screen back to
`/auth/callback?code=...`, where a route handler exchanges the code for a
session cookie.

To enable it:

1. In the Supabase dashboard: **Authentication → Providers → Google → enable**.
2. You need a Google OAuth Client ID and Secret. Create one at
   <https://console.cloud.google.com/apis/credentials> (create an OAuth 2.0
   Client of type "Web application").
3. In Google Cloud Console, add this **Authorized redirect URI** to the
   client (replace `<project-ref>` with your Supabase project reference):
   ```
   https://<project-ref>.supabase.co/auth/v1/callback
   ```
4. Paste the Client ID and Client Secret back into the Supabase Google
   provider settings and **Save**.
5. Restart the dev server. The button is hidden automatically when Supabase
   env vars are not configured, so the local-only flow is unaffected.

When a user signs in with Google for the first time, the
`on_auth_user_created` trigger in `supabase/schema.sql` auto-creates a row
in `profiles` with `display_name` taken from the email's local part. You
can rename it later from the **Profile** page.

## Notes on the Groq key

- The key is read from `process.env.GROQ_API_KEY` in a Next.js server Route
  Handler at `app/api/insights/route.ts`. It is **never** sent to the browser.
- `.env.local` is in `.gitignore`. Only `.env.example` is committed.
- The endpoint caches results for 10 minutes per (month, transaction-hash) to
  keep things fast and free.

## How data is scoped per user

Every `transactions`, `budgets`, `loans`, and `investments` row has a
`user_id uuid` column. A Postgres trigger (`on_auth_user_created`) creates a
matching row in `profiles` when a new user signs up. Row Level Security
policies restrict all reads and writes to `auth.uid() = user_id`, so a user
can never see another user's data.

## Migrating to a real backend later

`lib/repository.ts` defines the `Repository` interface. There are two
implementations:

- `lib/localRepo.ts` — localStorage (offline, single-device).
- `lib/supabaseRepo.ts` — Supabase / Postgres (current default once auth is
  configured).

`components/auth/AuthProvider.tsx` swaps the active repository when the user
signs in or out. No UI code needs to change.

## Scripts

```bash
npm run dev     # local dev server
npm run build   # production build
npm run start   # run production build
```
