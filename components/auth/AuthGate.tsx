"use client";
import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuth } from "./AuthProvider";
import { Skeleton } from "@/components/ui/Skeleton";
import { SignedInBanner } from "./SignedInBanner";

export function AuthGate({ children }: { children: React.ReactNode }) {
  const { ready, user, configured } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const isAuthPage = pathname === "/login" || pathname === "/signup";

  // The cached session in AuthProvider hydrates `user` and `profile`
  // synchronously on the first client render. That means for a signed-in
  // user, `user` is truthy on render #1 even though `ready` flips to true
  // a moment later (after the real getSession() returns). We use `user`
  // as a "have something to show" signal so the cached UI paints
  // immediately, instead of flashing the full-screen skeleton. The
  // onAuthStateChange listener below reconciles if the cookie has gone
  // stale.

  // Watchdog: if `ready` doesn't flip to true within 8 seconds, the session
  // check is wedged. Surface that to the user instead of an infinite
  // Skeleton — they can hard-refresh or click "Try again".
  const [watchdogFired, setWatchdogFired] = useState(false);
  useEffect(() => {
    if (ready) return;
    const t = window.setTimeout(() => setWatchdogFired(true), 8000);
    return () => window.clearTimeout(t);
  }, [ready]);
  // Reset the watchdog once we become ready.
  useEffect(() => {
    if (ready) setWatchdogFired(false);
  }, [ready]);

  useEffect(() => {
    if (!ready) return;
    if (!configured) return; // local mode — no gate
    // Auto-redirect only when signed-out users hit a protected route. We
    // intentionally do NOT redirect signed-in users away from /login or
    // /signup — they may want to switch accounts, and the SignedInBanner
    // gives them a one-click sign-out.
    if (!user && !isAuthPage) {
      router.replace("/login");
    }
  }, [ready, user, configured, isAuthPage, router]);

  // Auth pages (/login, /signup) render immediately. The shell/redirect logic
  // above still runs, but we don't block paint on the session check.
  if (isAuthPage) {
    // If a session is already valid and the user lands on /login or /signup,
    // we still render the form — but show a small "Already signed in"
    // affordance so the user can sign out / switch account. The page itself
    // works; the banner is informational, not a redirect.
    if (ready && user) {
      return (
        <>
          {children}
          <SignedInBanner />
        </>
      );
    }
    return <>{children}</>;
  }

  // Protected pages: show a friendly skeleton while we figure out auth —
  // but if we have a cached user (i.e., AuthProvider rehydrated from
  // sessionStorage), render the children immediately. The cached state
  // paints on the first frame; onAuthStateChange will reconcile if the
  // cookie has expired.
  if (!ready && !user) {
    if (watchdogFired) {
      return (
        <div className="grid min-h-screen place-items-center bg-bg px-4">
          <div className="w-full max-w-md space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center animate-fade-in">
            <p className="text-sm font-semibold text-amber-900">
              Taking longer than usual to verify your session.
            </p>
            <p className="text-xs text-amber-800">
              The Supabase server may be unreachable from your network. You can
              try again, or refresh the page.
            </p>
            <div className="flex justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex h-9 items-center justify-center rounded-xl bg-amber-600 px-4 text-sm font-medium text-white transition-all duration-200 ease-smooth hover:-translate-y-0.5 hover:bg-amber-700"
              >
                Refresh
              </button>
              <button
                type="button"
                onClick={() => router.replace("/login")}
                className="inline-flex h-9 items-center justify-center rounded-xl border border-amber-300 bg-white px-4 text-sm font-medium text-amber-900 transition-all duration-200 ease-smooth hover:-translate-y-0.5 hover:bg-amber-50 dark:border-amber-700 dark:bg-amber-900/40 dark:text-amber-100 dark:hover:bg-amber-900/60"
              >
                Go to login
              </button>
            </div>
          </div>
        </div>
      );
    }
    return (
      <div className="grid min-h-screen place-items-center bg-bg">
        <div className="w-full max-w-md space-y-4 p-6 animate-fade-in">
          <div className="mx-auto flex items-center justify-center">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-b from-primary-500 to-primary-600 text-white shadow-glow">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-5 w-5"
              >
                <path d="M21 12V7H5a2 2 0 0 1 0-4h14v4" />
                <path d="M3 5v14a2 2 0 0 0 2 2h16v-5" />
                <path d="M18 12a2 2 0 0 0 0 4h4v-4Z" />
              </svg>
            </span>
          </div>
          <Skeleton className="mx-auto h-3 w-24" />
          <div className="grid grid-cols-2 gap-3 pt-4">
            <Skeleton className="h-24 w-full rounded-2xl" />
            <Skeleton className="h-24 w-full rounded-2xl" />
            <Skeleton className="h-24 w-full rounded-2xl" />
            <Skeleton className="h-24 w-full rounded-2xl" />
          </div>
          <Skeleton className="h-40 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  // Ready, but the user is signed out in configured mode and we're on a
  // protected route. The effect above will redirect; render nothing in the
  // meantime so we don't flash the protected UI.
  if (configured && !user) return null;

  return <>{children}</>;
}
