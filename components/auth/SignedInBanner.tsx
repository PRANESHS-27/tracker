"use client";
import { LogOut } from "lucide-react";
import { useAuth } from "./AuthProvider";

/**
 * Tiny floating banner shown above the login/signup form when the user is
 * already signed in. Lets them sign out without having to navigate to the
 * dashboard first — useful when they want to switch accounts.
 *
 * It does NOT replace the form; the form is still rendered so the user can
 * sign in as a different user from the same browser without first signing
 * out. The auto-redirect in AuthGate is removed in favor of this banner so
 * the page doesn't silently flash a redirect.
 */
export function SignedInBanner() {
  const { signOut, profile } = useAuth();

  const onSignOut = async () => {
    await signOut();
    // Hard reload so all client state is gone and the form is empty.
    window.location.reload();
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 top-4 z-50 flex justify-center px-4">
      <div className="pointer-events-auto inline-flex max-w-md items-center gap-3 rounded-2xl border border-primary-200 bg-surface/90 px-3 py-2 text-xs text-ink shadow-soft backdrop-blur animate-fade-in dark:border-border">
        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-primary-100 text-primary-700 font-semibold dark:bg-primary-tint dark:text-primary-300">
          {(profile?.displayName ?? "?").slice(0, 1).toUpperCase()}
        </span>
        <span className="text-ink-soft">
          You&apos;re signed in as{" "}
          <span className="font-medium text-ink">
            {profile?.displayName ?? "your account"}
          </span>
          . Sign out to switch accounts.
        </span>
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-primary-200 bg-surface px-2.5 text-xs font-medium text-ink transition-all duration-200 ease-smooth hover:-translate-y-0.5 hover:border-primary-300 hover:bg-primary-50 hover:shadow-soft dark:border-border dark:hover:bg-primary-tint"
        >
          <LogOut className="h-3 w-3" />
          Sign out
        </button>
      </div>
    </div>
  );
}
