"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { User } from "@supabase/supabase-js";
import type { CurrencyCode, UserProfile } from "@/types";
import { getSupabaseBrowser, isSupabaseConfigured } from "@/lib/supabaseClient";
import { trySupabaseRepo, resetSupabaseRepo } from "@/lib/supabaseRepo";
import { setRepository } from "@/lib/repository";
import { localRepo, setLocalUser } from "@/lib/localRepo";
import { setActiveDataCacheKey } from "@/hooks/useData";

// ---------------------------------------------------------------------------
// Session cache (sessionStorage)
// ---------------------------------------------------------------------------
// We mirror the signed-in user + profile into sessionStorage so the Topbar
// and Profile page can render with the right state on the first paint, before
// any Supabase call completes. Without this, every page load shows a brief
// "Sign in" flash (ProfileDropdown) or a stuck "Loading profile…" (Profile
// page) because the React state lags the session cookie by a network round
// trip.
//
// sessionStorage is per-tab, scoped to the origin, and is the right place
// for short-lived session data — it doesn't outlive a browser close and is
// automatically isolated per tab. We store only what we need to render the
// UI (not the Supabase User object, which contains non-serializable fields).

const CACHE_KEY = "mintly:auth:v1";

type CachedAuth = {
  userId: string;
  email: string;
  displayName: string;
  avatarColor: string;
  currency: CurrencyCode;
  monthlyIncomeMinor: number;
};

function readCache(): { user: User; profile: UserProfile } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const c = JSON.parse(raw) as Partial<CachedAuth>;
    if (
      typeof c.userId !== "string" ||
      typeof c.email !== "string" ||
      typeof c.displayName !== "string" ||
      typeof c.avatarColor !== "string" ||
      typeof c.currency !== "string" ||
      typeof c.monthlyIncomeMinor !== "number"
    ) {
      return null;
    }
    // Build a minimal User-shaped object. We only ever read .id and .email
    // from this cached value, so the rest can be empty. Supabase's User type
    // has many fields; we fill the ones our code touches.
    const user = {
      id: c.userId,
      email: c.email,
      app_metadata: {},
      user_metadata: {},
      aud: "",
      created_at: "",
    } as unknown as User;
    const profile: UserProfile = {
      id: c.userId,
      email: c.email,
      displayName: c.displayName,
      avatarColor: c.avatarColor,
      currency: c.currency as CurrencyCode,
      monthlyIncomeMinor: c.monthlyIncomeMinor,
    };
    return { user, profile };
  } catch {
    return null;
  }
}

function writeCache(profile: UserProfile) {
  if (typeof window === "undefined") return;
  try {
    const payload: CachedAuth = {
      userId: profile.id,
      email: profile.email,
      displayName: profile.displayName,
      avatarColor: profile.avatarColor,
      currency: profile.currency,
      monthlyIncomeMinor: profile.monthlyIncomeMinor,
    };
    window.sessionStorage.setItem(CACHE_KEY, JSON.stringify(payload));
  } catch {
    // sessionStorage may be unavailable (private mode, quota). Non-fatal.
  }
}

function clearCache() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(CACHE_KEY);
  } catch {
    // ignore
  }
}

function hasCachedSession(): boolean {
  return readCache() !== null;
}

type AuthState = {
  ready: boolean;            // initial session check done
  configured: boolean;       // env vars present
  user: User | null;
  profile: UserProfile | null;
  signIn: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signUp: (
    email: string,
    password: string,
    displayName: string
  ) => Promise<{ ok: boolean; error?: string; needsConfirmation?: boolean }>;
  signInWithGoogle: () => Promise<{ ok: boolean; error?: string }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  setCurrency: (c: CurrencyCode) => void; // local-only fallback
};

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  // SSR/initial-client state is intentionally `null` for everything —
  // it has to match what the server rendered. We pull the cached session
  // from sessionStorage in a `useEffect` below, so the Skeleton flashes
  // for one paint, then the cached UI replaces it. This is what makes
  // the React hydration check pass.
  //
  // Without this, the server renders the unauthenticated Skeleton while
  // the client (which can see sessionStorage) tries to hydrate the
  // signed-in Shell — that mismatch shows up as the dreaded "Hydration
  // failed" error overlay and a "1 error" toast in the dev corner.
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [currency, setCurrencyState] = useState<CurrencyCode>("INR");

  // First effect: lift the sessionStorage cache into React state. Runs
  // only on the client, after hydration, so the server and the first
  // client render are identical. The cache is just a synchronous fast
  // path so the Skeleton disappears on the next paint instead of after
  // the Supabase `getSession()` round-trip.
  useEffect(() => {
    const c = readCache();
    if (c) {
      setUser(c.user);
      setProfile(c.profile);
      setCurrencyState(c.profile.currency);
      setReady(true);
    }
    // We intentionally only run this once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const configured = isSupabaseConfigured();

  // Load the profile from Supabase. If the row doesn't exist (e.g. the
  // on_auth_user_created trigger wasn't installed, or the user signed up
  // before schema.sql was applied), we create a row on demand so the app
  // can proceed — otherwise the user is stuck on "Loading profile…"
  // forever and gets bounced to /login by the middleware.
  const loadProfile = useCallback(async (uid: string) => {
    // Inner work: the actual Supabase read/insert. Wrapped in withTimeout
    // so a hung network call can't block the cache write indefinitely —
    // we always want the UI to reflect "ready" within a few seconds.
    const work = async (): Promise<UserProfile | null> => {
      const supabase = getSupabaseBrowser();
      // Read the email directly from the auth client — this is always fresh,
      // whereas the React `user` state can be stale across the boundary
      // between Supabase's onAuthStateChange firing and our component
      // re-rendering.
      const { data: authData } = await supabase.auth.getUser();
      const email = authData?.user?.email ?? "";
      const meta = (authData?.user?.user_metadata ?? {}) as {
        display_name?: string;
      };
      const fallbackName =
        meta.display_name?.trim() ||
        (email ? email.split("@")[0] : "User");

      // First try: profile already exists.
      const { data, error } = await supabase
        .from("profiles")
        .select("id, display_name, avatar_color, currency, monthly_income_minor")
        .eq("id", uid)
        .maybeSingle();

      if (!error && data) {
        return {
          id: data.id,
          email,
          displayName: data.display_name,
          avatarColor: data.avatar_color ?? "#1F9D55",
          currency: (data.currency as CurrencyCode) ?? "INR",
          monthlyIncomeMinor: data.monthly_income_minor ?? 0,
        };
      }

      // Missing profile: insert one. RLS policy "own profile insert" allows
      // insert with auth.uid() = id, so this is safe from the browser.
      if (error && error.code !== "PGRST116") {
        // Real error (not just "no rows") — don't try to insert.
        throw error;
      }
      const { data: created, error: insertErr } = await supabase
        .from("profiles")
        .insert({ id: uid, display_name: fallbackName })
        .select("id, display_name, avatar_color, currency, monthly_income_minor")
        .single();
      if (insertErr || !created) {
        throw insertErr ?? new Error("Profile insert returned no row");
      }
      return {
        id: created.id,
        email,
        displayName: created.display_name,
        avatarColor: created.avatar_color ?? "#1F9D55",
        currency: (created.currency as CurrencyCode) ?? "INR",
        monthlyIncomeMinor: created.monthly_income_minor ?? 0,
      };
    };

    try {
      const p = await withTimeout<UserProfile | null>(work(), 5000, "Load profile");
      if (p) {
        setProfile(p);
        setCurrencyState(p.currency);
        writeCache(p);
      }
      return p;
    } catch (e) {
      // Log instead of swallowing — a silent failure here is what made
      // /profile hang on "Loading profile…" before the cache was added.
      // The cached profile (if any) stays in place; the next page load
      // will retry.
      // eslint-disable-next-line no-console
      console.warn("[AuthProvider] loadProfile failed:", e);
      return null;
    }
  }, []);

  // Initial session check + subscribe to changes.
  useEffect(() => {
    if (!configured) {
      // No Supabase env vars: use local repository with a local "guest" user.
      setActiveDataCacheKey("local");
      setLocalUser("local");
      setRepository(localRepo);
      const localProfile = {
        id: "local",
        email: "guest@local",
        displayName: "Guest",
        avatarColor: "#1F9D55",
        currency,
        monthlyIncomeMinor: 0,
      };
      setProfile(localProfile);
      writeCache(localProfile);
      setReady(true);
      return;
    }

    const supabase = getSupabaseBrowser();

    // getSession() can hang on a flaky network — the Skeleton would sit
    // forever if it did. Guard with a timeout AND a .catch so `ready` is
    // always set. On timeout we just stop waiting; the onAuthStateChange
    // listener below will populate `user` once Supabase becomes reachable,
    // and AuthGate redirects appropriately.
    const markReady = () => setReady(true);

    withTimeout<{ data: { session: { user: User } | null } }>(
      supabase.auth.getSession(),
      5000,
      "Initial session check"
    )
      .then(({ data }) => {
        const u = data.session?.user ?? null;
        setUser(u);
        setActiveDataCacheKey(u?.id ?? null);
        if (u) {
          // Point the local repository at this user's namespace so that
          // the brief window before the Supabase repo is wired up still
          // reads/writes the correct per-user data.
          setLocalUser(u.id);
          // ALWAYS switch to the Supabase repo immediately when a user
          // is signed in. Doing it inside the `loadProfile().then(...)`
          // (as we used to) meant a slow or failed profile load left the
          // app showing localStorage data — which could be another
          // user's stale sample data, including items the current user
          // never added. Profile is just enrichment; data access is
          // independent.
          const supaRepo = trySupabaseRepo();
          if (supaRepo) setRepository(supaRepo);
          // Profile load is best-effort; AuthGate shouldn't wait on it.
          // On failure, the cached profile (if any) stays in place;
          // the user just sees a stale currency/display name until the
          // next page load retries.
          loadProfile(u.id).catch(() => {});
        } else {
          // Session is gone (cookie expired, signed out in another tab,
          // etc.) — drop the cached state so we don't render a stale UI
          // for a user who's no longer signed in.
          clearCache();
          setLocalUser(null);
          setRepository(localRepo);
        }
        markReady();
      })
      .catch(() => {
        // Don't touch `user` — onAuthStateChange will set it. Just unblock
        // the UI; AuthGate's existing logic handles the signed-out case.
        markReady();
      });

    const { data: sub } = supabase.auth.onAuthStateChange(async (_event: string, session: { user: User | null } | null) => {
      const u = session?.user ?? null;
      setUser(u);
      setActiveDataCacheKey(u?.id ?? null);
      if (u) {
        setLocalUser(u.id);
        // Same fix as above: switch to Supabase immediately. We used
        // to wait for `loadProfile` to resolve first, which meant a
        // hung profile load left the app on the local repo and the
        // user saw a confusing mix of "their" data and leftover
        // localStorage data from a previous guest session.
        const supaRepo = trySupabaseRepo();
        if (supaRepo) setRepository(supaRepo);
        // Best-effort profile refresh; failure is non-fatal.
        loadProfile(u.id).catch(() => {});
      } else {
        clearCache();
        resetSupabaseRepo();
        setLocalUser(null);
        setRepository(localRepo);
        setProfile(null);
      }
    });

    return () => {
      sub.subscription.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [configured]);

  // Wraps a promise with a timeout so the UI never gets stuck on a hanging
  // network call. Returns a tagged result so the caller can show a clear error.
  // Explicit `<T,>` keeps the call-site destructuring (`{ data, error }`)
  // type-safe; an inferred T falls back to `unknown` when the inner promise
  // resolves to a generic shape, which breaks the destructure.
  function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const t = window.setTimeout(
        () => reject(new Error(`${label} timed out after ${ms}ms`)),
        ms
      );
      p.then(
        (v) => {
          window.clearTimeout(t);
          resolve(v);
        },
        (e) => {
          window.clearTimeout(t);
          reject(e);
        }
      );
    });
  }

  // Supabase's auth API returns the same generic "Invalid login credentials"
  // for almost every wrong-credential case (unknown email, wrong password,
  // unconfirmed email, locked account). That's accurate but unhelpful for
  // a login form — the user can't tell whether to fix the email or the
  // password. Translate the common cases into a friendly line so the form
  // can surface a single clear message. Specific phrases (from the
  // supabase-js AuthError messages) win over the generic fallback so we
  // don't accidentally swallow a real error.
  function friendlyAuthError(message: string): string {
    const m = message.toLowerCase();
    if (m.includes("invalid login") || m.includes("invalid credentials")) {
      return "Invalid email or password. Please try again.";
    }
    if (m.includes("email not confirmed")) {
      return "Please confirm your email before signing in. Check your inbox for the verification link.";
    }
    if (m.includes("user not found")) {
      return "We couldn't find an account with that email.";
    }
    if (m.includes("rate limit") || m.includes("too many requests")) {
      return "Too many sign-in attempts. Please wait a moment and try again.";
    }
    if (m.includes("network") || m.includes("fetch")) {
      return "Network error. Check your connection and try again.";
    }
    return message || "Sign in failed. Please try again.";
  }

  const signIn = useCallback(
    async (email: string, password: string) => {
      try {
        const supabase = getSupabaseBrowser();
        // Pin the result type so `withTimeout<T>` doesn't widen to `unknown`
        // (which would break the `{ data, error }` destructure below).
        type SignInResult = Awaited<
          ReturnType<typeof supabase.auth.signInWithPassword>
        >;
        const { data, error } = await withTimeout<SignInResult>(
          supabase.auth.signInWithPassword({ email, password }),
          12000,
          "Sign in"
        );
        if (error) {
          // Supabase returns the same generic "Invalid login credentials"
          // for both wrong-email and wrong-password (and for unconfirmed
          // email), which is technically correct but unhelpful. Translate
          // the common cases into a user-friendly line so the form can
          // surface it without making the user guess.
          return { ok: false, error: friendlyAuthError(error.message) };
        }
        if (data.user) {
          // Kick off profile load in the background — don't block the redirect.
          // The AuthGate will redirect us; the profile just enriches the UI.
          loadProfile(data.user.id)
            .then((p) => {
              if (p) {
                const repo = trySupabaseRepo();
                if (repo) setRepository(repo);
              }
            })
            .catch(() => {});
        }
        return { ok: true };
      } catch (e: unknown) {
        return { ok: false, error: e instanceof Error ? e.message : "Sign in failed" };
      }
    },
    [loadProfile]
  );

  const signUp = useCallback(
    async (email: string, password: string, displayName: string) => {
      try {
        const supabase = getSupabaseBrowser();
        // Pin the result type so `withTimeout<T>` doesn't widen to `unknown`
        // (which would break the `{ data, error }` destructure below).
        type SignUpResult = Awaited<ReturnType<typeof supabase.auth.signUp>>;
        const { data, error } = await withTimeout<SignUpResult>(
          supabase.auth.signUp({
            email,
            password,
            options: { data: { display_name: displayName } },
          }),
          12000,
          "Sign up"
        );
        if (error) {
          return { ok: false, error: friendlyAuthError(error.message) };
        }
        // Supabase returns `data.session = null` when email confirmation is
        // required. Treat that as success but flag it so the form can show
        // a "check your email" state instead of redirecting (which would
        // bounce the user back to /login via middleware).
        if (!data.session && data.user) {
          return { ok: true, needsConfirmation: true };
        }
        if (data.session && data.user) {
          loadProfile(data.user.id)
            .then((p) => {
              if (p) {
                const repo = trySupabaseRepo();
                if (repo) setRepository(repo);
              }
            })
            .catch(() => {});
        }
        return { ok: true };
      } catch (e: unknown) {
        return { ok: false, error: e instanceof Error ? e.message : "Sign up failed" };
      }
    },
    [loadProfile]
  );

  const signInWithGoogle = useCallback(async () => {
    if (!configured) {
      return { ok: false, error: "Google sign-in is unavailable in local mode" };
    }
    try {
      const supabase = getSupabaseBrowser();
      // Pin the result type so `withTimeout<T>` doesn't widen to `unknown`
      // (which would break the `{ data, error }` destructure below).
      type GoogleResult = Awaited<
        ReturnType<typeof supabase.auth.signInWithOAuth>
      >;
      // Redirects the browser to Google's consent screen, then back to
      // /auth/callback?code=... where the route handler exchanges the code
      // for a session cookie. We pass redirectTo explicitly so the callback
      // URL is always the current origin (works for localhost + prod).
      const { data, error } = await withTimeout<GoogleResult>(
        supabase.auth.signInWithOAuth({
          provider: "google",
          options: {
            redirectTo: `${window.location.origin}/auth/callback`,
            queryParams: { prompt: "select_account" },
          },
        }),
        12000,
        "Google sign in"
      );
      if (error) return { ok: false, error: error.message };
      // signInWithOAuth returns a URL to redirect to; the browser is on its
      // way there by the time we resolve. `data?.url` is just a hint.
      void data;
      return { ok: true };
    } catch (e: unknown) {
      return {
        ok: false,
        error: e instanceof Error ? e.message : "Google sign in failed",
      };
    }
  }, [configured]);

  const signOut = useCallback(async () => {
    if (!configured) {
      setActiveDataCacheKey("local");
      setLocalUser("local");
      setRepository(localRepo);
      setProfile(null);
      setUser(null);
      return;
    }
    try {
      const supabase = getSupabaseBrowser();
      await supabase.auth.signOut();
    } catch {
      // ignore
    }
    clearCache();
    // Drop the in-memory data cache for the previous user so the next
    // sign-in starts with a clean slate and doesn't briefly show the
    // previous user's data.
    setActiveDataCacheKey(null);
    resetSupabaseRepo();
    setLocalUser(null);
    setRepository(localRepo);
    setProfile(null);
    setUser(null);
  }, [configured]);

  const refreshProfile = useCallback(async () => {
    if (user) await loadProfile(user.id);
  }, [user, loadProfile]);

  const setCurrency = useCallback((c: CurrencyCode) => {
    setCurrencyState(c);
    setProfile((prev) => {
      if (!prev) return prev;
      const next = { ...prev, currency: c };
      // Keep the cache aligned with the in-memory state so a reload paints
      // the right currency immediately.
      writeCache(next);
      return next;
    });
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      ready,
      configured,
      user,
      profile,
      signIn,
      signUp,
      signInWithGoogle,
      signOut,
      refreshProfile,
      setCurrency,
    }),
    [
      ready,
      configured,
      user,
      profile,
      signIn,
      signUp,
      signInWithGoogle,
      signOut,
      refreshProfile,
      setCurrency,
    ]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
