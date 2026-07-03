"use client";
import { useState } from "react";
import { useAuth } from "./AuthProvider";

/**
 * "Continue with Google" button. Uses Supabase's signInWithOAuth, which
 * redirects the browser to Google's consent screen and bounces back to
 * /auth/callback?code=... where the route handler exchanges the code for a
 * session cookie. We do the call from the client because Supabase's OAuth
 * flow initiates via window.location.
 *
 * Hidden in local-only mode (no Supabase configured) — the parent
 * doesn't need to know that detail, it just won't render.
 */
export function GoogleButton({ label = "Continue with Google" }: { label?: string }) {
  const { signInWithGoogle, configured } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!configured) return null;

  const onClick = async () => {
    setError(null);
    setBusy(true);
    const res = await signInWithGoogle();
    // We don't `setBusy(false)` on the success path — the browser is being
    // redirected to Google and the component will unmount. Only flip back
    // if we got an error.
    if (!res.ok) {
      setBusy(false);
      setError(res.error ?? "Google sign in failed");
    }
  };

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={onClick}
        disabled={busy}
        className="group/google inline-flex h-11 w-full items-center justify-center gap-3 rounded-xl border border-primary-200 bg-surface px-4 text-sm font-medium text-ink shadow-soft transition-all duration-200 ease-smooth hover:-translate-y-0.5 hover:border-primary-300 hover:bg-primary-50/40 hover:shadow-card-hover active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-300 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:border-border dark:focus-visible:ring-offset-bg disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy ? (
          <span className="inline-flex items-center gap-2">
            <span className="h-4 w-4 animate-spin-slow rounded-full border-2 border-primary-200 border-t-primary-500" />
            Redirecting…
          </span>
        ) : (
          <>
            <GoogleG className="h-4 w-4 transition-transform duration-300 ease-spring group-hover/google:scale-110" />
            {label}
          </>
        )}
      </button>
      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

/** Inline "G" logo so we don't pull a new icon dependency. */
function GoogleG({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 48 48"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        fill="#FFC107"
        d="M43.611 20.083H42V20H24v8h11.303C33.832 32.91 29.272 36 24 36c-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"
      />
      <path
        fill="#FF3D00"
        d="m6.306 14.691 6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238A11.91 11.91 0 0 1 24 36c-5.245 0-9.787-3.066-11.293-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 0 1-4.087 5.571l.003-.002 6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"
      />
    </svg>
  );
}
