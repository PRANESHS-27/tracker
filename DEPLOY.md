# Deploy Mintly to Vercel + Supabase (free, ~12 min)

This is the exact sequence to take the app from "works on localhost" to
"live at `*.vercel.app` with everyone having their own account". No
code changes are required — the app already has Supabase auth, a
per-user Postgres schema with Row Level Security, and a Groq AI
endpoint.

**Cost: $0/mo.** Vercel Hobby + Supabase Free + Groq Free cover
launch-scale traffic for a personal finance app.

---

## Prerequisites (once)

- A **GitHub account** that owns `praneshs.cs24/finance-app` (already set).
- The latest commit pushed: `git push origin main`.
- A modern browser.

---

## Step 1 — Supabase (5 min)

1. <https://supabase.com/dashboard/sign-up> → sign up with **GitHub**.
2. Click **New project** →
   - Name: `mintly`
   - Database password: a strong one you save somewhere
   - Region: closest to you
   - Plan: **Free**
   - **Create new project** (~90 sec to provision)
3. Wait for "Project ready".
4. **SQL Editor** (left sidebar) → **+ New query**.
5. Run these three queries in order, each in its own query, **Run** after each:
   - **Query 1**: contents of `supabase/schema.sql` (167 lines)
   - **Query 2**: contents of `supabase/migration-emi-tracking.sql` (21 lines)
   - **Query 3**: contents of `supabase/migration-recurring-rules.sql` (59 lines)
6. **Project Settings → API** (gear icon, bottom of left sidebar). Copy these
   three values to a notepad — you'll paste them into Vercel in step 3:
   - **URL** — e.g. `https://abcdefgh.supabase.co`
   - **anon** `public` key — long `eyJ...` string
   - **service_role** `secret` key — another `eyJ...` string (keep private)

### Step 1b — disable email confirmation

**Authentication → Providers → Email** → toggle **Confirm email → OFF** →
**Save**. This lets users sign in immediately. (Re-enable later if spam shows up.)

---

## Step 2 — Groq API key (2 min, optional but recommended)

The AI Summary on `/insights` calls Groq. The endpoint returns a friendly
503 if the key is missing, so the app works without it.

1. <https://console.groq.com> → sign up free (no card).
2. **API Keys → Create API Key** → name it `mintly-vercel` → copy the `gsk_...` value.

---

## Step 3 — Vercel (3 min)

1. <https://vercel.com/signup> → sign up with the **GitHub account that
   owns `praneshs.cs24/finance-app`** (so it can see the repo).
2. **Add New → Project** → find `praneshs.cs24/finance-app` → **Import**.
3. Framework preset: **Next.js** (auto-detected). Leave the defaults.
4. **Environment Variables** — add these four:

   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | `https://abcdefgh.supabase.co` |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `eyJ...` (the anon key) |
   | `SUPABASE_SERVICE_ROLE_KEY` | `eyJ...` (the service_role key) |
   | `GROQ_API_KEY` | `gsk_...` (or skip) |

5. Click **Deploy**. Vercel runs `next build` in ~90s and gives you a
   URL like `https://mintly-xxxx.vercel.app`. Copy it.

---

## Step 4 — wire the redirect URL (1 min)

1. Back in Supabase: **Authentication → URL Configuration**:
   - **Site URL**: paste your Vercel URL.
   - **Redirect URLs**: **Add URL** → paste `<your-vercel-url>/auth/callback`.
2. In Vercel: **Deployments** tab → click **⋯** on the latest deployment →
   **Redeploy**. This forces a fresh build with the latest env vars baked in.

---

## Step 5 — smoke test (2 min)

1. Open your Vercel URL → should land on `/login` (middleware redirect).
2. **Sign up** with any email + password. Because email confirmation is
   off, sign-in is immediate.
3. **Profile** — display name should auto-populate from your email's
   local-part (e.g. `pranesh` for `pranesh@example.com`). This proves
   the `on_auth_user_created` trigger fired.
4. **Dashboard → Quick add** → add a transaction.
5. **Open in incognito / different browser** → sign in with the same
   credentials → the transaction should be there. **This proves
   cross-device sync works.**
6. **Insights** → if you set the Groq key, the AI summary card should
   populate within ~3s. If not, the card should show a friendly
   "not configured" state, not crash.
7. **Profile → Delete account** → confirm. All your data should
   disappear from Supabase (cascade FK).

---

## Pushing the perf-pass commit (do this BEFORE step 3 if you haven't already)

```bash
git push origin main
```

Vercel auto-deploys from `main` on every push.

---

## Cost summary ($0/mo)

| Service | Free tier | What we use | Headroom |
|---|---|---|---|
| Vercel | 100GB bandwidth, 100 serverless-hrs/day, 6k build-min/mo | Static + SSR + 2 API routes | Plenty for launch |
| Supabase | 500MB Postgres, 50k MAU, 2GB bandwidth | 5 tables, RLS, auth | Plenty for launch |
| Groq | 14.4k req/day, 500k tokens/day | 1 call per insights load (10-min cache) | 100% headroom |

---

## Troubleshooting

**Vercel build fails with "supabase url not set"** — you forgot one of the
env vars. Add it in Vercel → Settings → Environment Variables, then
redeploy.

**Sign-up returns "Invalid login credentials"** — the user already exists
(sign-up vs. sign-in mismatch). Use a fresh email.

**Sign-up asks for email confirmation** — you skipped step 1b. Toggle
"Confirm email" off in Supabase Auth settings.

**AI Summary shows "GROQ_API_KEY is not set"** — that's expected if you
skipped step 2. Add the env var in Vercel and redeploy.

**Cross-device sync doesn't work** — check that `NEXT_PUBLIC_SUPABASE_URL`
in Vercel env vars matches the URL in your Supabase project settings.

**Build is slow / hangs** — the `.next/trace` file in the project can
get locked on Windows. Delete it locally and rebuild, or just let Vercel
do the build (it has its own clean checkout).
