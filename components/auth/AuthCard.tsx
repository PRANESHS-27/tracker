"use client";
import Link from "next/link";
import { Wallet } from "lucide-react";

export function AuthCard({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden bg-gradient-to-b from-bg via-bg to-primary-50 px-4 dark:from-bg dark:via-bg dark:to-surface-2">
      {/* layered backdrop: dot grid + soft green blobs */}
      <div className="pointer-events-none absolute inset-0 bg-grid opacity-50" />
      <div className="pointer-events-none absolute -left-32 top-10 h-80 w-80 rounded-full bg-primary-200/30 blur-3xl dark:bg-primary-500/20" />
      <div className="pointer-events-none absolute -bottom-24 -right-20 h-96 w-96 rounded-full bg-primary-300/20 blur-3xl dark:bg-primary-700/20" />

      <div className="relative w-full max-w-md">
        <Link
          href="/"
          className="mb-6 flex items-center justify-center gap-2 transition-transform duration-300 ease-spring hover:scale-105"
        >
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-b from-primary-500 to-primary-600 text-white shadow-glow">
            <Wallet className="h-5 w-5" />
          </span>
          <span className="font-display text-lg font-semibold tracking-tight text-ink">Mintly</span>
        </Link>

        <div
          className="relative overflow-hidden rounded-3xl border border-border bg-bg/90 p-6 shadow-card-hover backdrop-blur sm:p-8 animate-enter surface-elevated"
          style={{ animationDelay: "60ms" }}
        >
          {/* top accent line */}
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary-300 via-primary-500 to-primary-300" />
          <h1
            className="font-display text-2xl font-semibold tracking-tight text-ink animate-enter"
            style={{ animationDelay: "120ms" }}
          >
            {title}
          </h1>
          {subtitle && (
            <p
              className="mt-1 text-sm text-ink-soft animate-enter"
              style={{ animationDelay: "180ms" }}
            >
              {subtitle}
            </p>
          )}
          <div className="mt-6 animate-enter" style={{ animationDelay: "240ms" }}>
            {children}
          </div>
        </div>

        {footer && (
          <div
            className="mt-4 text-center text-sm text-ink-soft animate-enter"
            style={{ animationDelay: "360ms" }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
