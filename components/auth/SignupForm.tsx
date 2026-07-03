"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Lock, Mail, User as UserIcon, AlertCircle, CheckCircle2 } from "lucide-react";
import { useAuth } from "./AuthProvider";
import { AuthCard } from "./AuthCard";
import { GoogleButton } from "./GoogleButton";
import { Button, Input, Label } from "@/components/ui/Primitives";

export function SignupForm() {
  const { signUp, signIn, configured } = useAuth();
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  // Tracks whether the user is currently waiting on a confirmation email
  // (Supabase returns no session until they click the link). When this is
  // true, we offer a "Resend" button so they're not stuck.
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (password !== confirm) {
      setError("Passwords don't match");
      setShake(true);
      window.setTimeout(() => setShake(false), 280);
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters");
      setShake(true);
      window.setTimeout(() => setShake(false), 280);
      return;
    }
    if (!displayName.trim()) {
      setError("Please enter a display name");
      setShake(true);
      window.setTimeout(() => setShake(false), 280);
      return;
    }
    setBusy(true);
    const res = await signUp(email.trim(), password, displayName.trim());
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? "Sign up failed");
      setShake(true);
      window.setTimeout(() => setShake(false), 280);
      return;
    }
    // signUp returns { needsConfirmation: true } when Supabase couldn't
    // create a session (e.g. "Confirm email" is enabled in the dashboard).
    // In that case we stay on the signup page and tell the user to check
    // their inbox — the previous behaviour redirected to /, which the
    // middleware then bounced back to /login (no session cookie set yet).
    if (res.needsConfirmation) {
      setAwaitingConfirmation(true);
      setInfo(
        "Account created. Check your email to confirm, then sign in. " +
          "(If you don't see the email, check your spam folder.)"
      );
      return;
    }
    setInfo("Account created. Signing you in…");
    setTimeout(() => router.replace("/"), 400);
  };

  const onResend = async () => {
    if (!email) return;
    setBusy(true);
    const res = await signIn(email.trim(), password);
    setBusy(false);
    // signIn will fail with "Email not confirmed" — that's the signal that
    // the confirmation email has been re-sent.
    if (!res.ok) {
      setInfo(
        "If your account exists, a new confirmation email is on its way. " +
          "Please check your inbox."
      );
      return;
    }
    router.replace("/");
    router.refresh();
  };

  return (
    <AuthCard
      title="Create your account"
      subtitle="Track every rupee, dollar, and euro you spend."
      footer={
        <span>
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-medium text-primary-600 underline-offset-4 transition-all hover:text-primary-700 hover:underline"
          >
            Sign in
          </Link>
        </span>
      }
    >
      {!configured && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          Supabase env vars aren&apos;t set. Sign up will be a no-op in
          local-only mode. See <code className="rounded bg-amber-100/60 px-1 dark:bg-amber-900/40">.env.example</code>.
        </div>
      )}
      <form className="space-y-3" onSubmit={onSubmit}>
        <div>
          <Label htmlFor="name">Display name</Label>
          <div className="group relative">
            <UserIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft transition-colors duration-200 group-focus-within:text-primary-600" />
            <Input
              id="name"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Alex Morgan"
              className="pl-9"
            />
          </div>
        </div>
        <div>
          <Label htmlFor="email">Email</Label>
          <div className="group relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft transition-colors duration-200 group-focus-within:text-primary-600" />
            <Input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="pl-9"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="password">Password</Label>
            <div className="group relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft transition-colors duration-200 group-focus-within:text-primary-600" />
              <Input
                id="password"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="pl-9"
              />
            </div>
          </div>
          <div>
            <Label htmlFor="confirm">Confirm</Label>
            <div className="group relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft transition-colors duration-200 group-focus-within:text-primary-600" />
              <Input
                id="confirm"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="••••••••"
                className="pl-9"
              />
            </div>
          </div>
        </div>
        {error && (
          <p
            className={`flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 ${
              shake ? "animate-shake" : ""
            }`}
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            {error}
          </p>
        )}
        {info && (
          <p className="flex items-center gap-2 rounded-lg border border-primary-200 bg-primary-50 px-3 py-2 text-xs text-primary-700 animate-fade-in dark:border-border dark:bg-primary-tint dark:text-primary-300">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            {info}
          </p>
        )}
        {awaitingConfirmation && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 animate-fade-in">
            <p>
              We sent a confirmation link to <strong>{email}</strong>. After
              confirming, sign in below.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onResend}
              disabled={busy}
              className="mt-2"
            >
              Resend confirmation email
            </Button>
          </div>
        )}
        <Button type="submit" disabled={busy || awaitingConfirmation} className="w-full" size="lg">
          {busy ? (
            <span className="inline-flex items-center gap-2">
              <span className="h-4 w-4 animate-spin-slow rounded-full border-2 border-white/40 border-t-white" />
              Creating account…
            </span>
          ) : (
            <>
              Create account
              <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover/btn:translate-x-1" />
            </>
          )}
        </Button>
      </form>

      <div className="my-4 flex items-center gap-3 text-[11px] uppercase tracking-wide text-ink-soft">
        <span className="h-px flex-1 bg-primary-100 dark:bg-border" />
        or
        <span className="h-px flex-1 bg-primary-100 dark:bg-border" />
      </div>

      <GoogleButton label="Sign up with Google" />
    </AuthCard>
  );
}
