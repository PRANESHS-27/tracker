"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Lock, Mail, AlertCircle } from "lucide-react";
import { useAuth } from "./AuthProvider";
import { AuthCard } from "./AuthCard";
import { GoogleButton } from "./GoogleButton";
import { Button, Input, Label } from "@/components/ui/Primitives";

export function LoginForm() {
  const { signIn, configured } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const res = await signIn(email.trim(), password);
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? "Sign in failed");
      setShake(true);
      window.setTimeout(() => setShake(false), 280);
      return;
    }
    router.replace("/");
    router.refresh();
  };

  return (
    <AuthCard
      title="Welcome back"
      subtitle="Sign in to your Mintly account"
      footer={
        <span>
          Don&apos;t have an account?{" "}
          <Link
            href="/signup"
            className="font-medium text-primary-600 underline-offset-4 transition-all hover:text-primary-700 hover:underline"
          >
            Sign up
          </Link>
        </span>
      }
    >
      {!configured && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          Supabase env vars aren&apos;t set. You can still use the app in
          local-only mode once you sign in (data is stored in this browser
          only). See <code className="rounded bg-amber-100/60 px-1 dark:bg-amber-900/40">.env.example</code>.
        </div>
      )}
      <form className="space-y-3" onSubmit={onSubmit}>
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
        <div>
          <Label htmlFor="password">Password</Label>
          <div className="group relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft transition-colors duration-200 group-focus-within:text-primary-600" />
            <Input
              id="password"
              type="password"
              required
              minLength={6}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="pl-9"
            />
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
        <Button type="submit" disabled={busy} className="w-full" size="lg">
          {busy ? (
            <span className="inline-flex items-center gap-2">
              <span className="h-4 w-4 animate-spin-slow rounded-full border-2 border-white/40 border-t-white" />
              Signing in…
            </span>
          ) : (
            <>
              Sign in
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

      <GoogleButton label="Continue with Google" />
    </AuthCard>
  );
}
