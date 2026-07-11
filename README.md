# Mintly — Personal Finance Web App

A Next.js 14 personal finance app with Supabase auth + Postgres and a Groq-powered
AI summary. Ships ready to deploy to Vercel.

> **Full deployment walkthrough → [DEPLOY.md](./DEPLOY.md)** (Supabase + Vercel,
> ~12 minutes, $0/mo).

## Stack

- Next.js 14 (App Router) + TypeScript
- Tailwind CSS, Recharts, lucide-react, date-fns
- Supabase (`@supabase/ssr`) — auth, Postgres, RLS
- Groq (`llama-3.1-8b-instant`) — AI insights (server-side only)

## Local development

Requires **Node.js 18.17+**.

```bash
npm install
cp .env.example .env.local        # fill in the four keys
npm run dev                       # http://localhost:3000
```

If Supabase env vars are missing, the app still runs in **local mode** — data
stays in this browser only. With the env vars set, you get real auth and
cross-device sync.

## Environment variables

| Name | Where it's used | Required? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Browser + server | Yes (for auth) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser + server | Yes (for auth) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only (`/api/profile`) | Yes (for delete-account) |
| `GROQ_API_KEY` | Server only (`/api/insights`) | Optional — app shows a friendly "not configured" state without it |

Never commit `.env.local`. Only `.env.example` is in git.

## Deploy to Vercel (one command)

```bash
# 1. Push to GitHub (Vercel imports from there)
git push origin main

# 2. Import the repo at https://vercel.com/new
#    Framework preset: Next.js (auto)
#    Add the four env vars from the table above
#    Click Deploy
```

Or via the Vercel CLI:

```bash
npm i -g vercel
vercel              # first run: log in, link to project, set env vars
vercel --prod       # promote to production
```

`vercel.json` is already configured (framework: `nextjs`, build: `next build`,
install: `npm install`).

## Project layout

```
app/             # Next.js App Router (routes, API, layouts)
components/      # UI + auth + charts + tables
lib/             # repo, analytics, money utils, supabase clients
hooks/           # client-side hooks
types/           # shared TS types
supabase/        # schema.sql + migrations (run these in Supabase SQL editor)
scripts/         # local dev helpers (PowerShell)
```

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Local dev server on :3000 |
| `npm run build` | Production build |
| `npm run start` | Run the production build |
| `npm run lint` | Next.js linter |
| `npm run typecheck` | TypeScript check, no emit |

## More docs

- [DEPLOY.md](./DEPLOY.md) — step-by-step Vercel + Supabase deploy
- [supabase/schema.sql](./supabase/schema.sql) — full schema with RLS policies
- [supabase/migration-emi-tracking.sql](./supabase/migration-emi-tracking.sql)
- [supabase/migration-recurring-rules.sql](./supabase/migration-recurring-rules.sql)
