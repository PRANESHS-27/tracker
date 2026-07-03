import { type ReactNode } from "react";
import clsx from "clsx";
import { CountUp } from "./CountUp";

export function Card({
  children,
  className,
  title,
  action,
  interactive = false,
}: {
  children: ReactNode;
  className?: string;
  title?: ReactNode;
  action?: ReactNode;
  /** When true, the card lifts on hover with a smooth shadow transition. */
  interactive?: boolean;
}) {
  return (
    <div
      className={clsx(
        "group relative overflow-hidden rounded-2xl border border-primary-100 bg-surface shadow-soft dark:border-border",
        interactive && "card-interactive cursor-default",
        className
      )}
    >
      {/* subtle top accent line that brightens on hover for interactive cards */}
      <div
        className={clsx(
          "pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary-300/0 to-transparent transition-opacity duration-300",
          interactive && "via-primary-300/60 opacity-0 group-hover:opacity-100"
        )}
      />
      {(title || action) && (
        <div className="flex items-center justify-between px-5 pt-5">
          {title && <h3 className="text-base font-semibold text-ink">{title}</h3>}
          {action}
        </div>
      )}
      <div className={clsx("p-5", title || action ? "pt-3" : "")}>{children}</div>
    </div>
  );
}

export function KpiCard({
  label,
  value,
  hint,
  tone = "default",
  icon,
  /** Pass a number to animate it (count-up). Strings render as-is. */
  numericValue,
  format,
}: {
  label: string;
  /** Static value (string/JSX). Required if `numericValue` is not provided. */
  value?: ReactNode;
  hint?: ReactNode;
  tone?: "default" | "income" | "expense";
  icon?: ReactNode;
  /** Pass a number to animate it (count-up). When set, `value` is ignored. */
  numericValue?: number;
  /** Optional formatter for the count-up animation. Defaults to a locale string. */
  format?: (n: number) => ReactNode;
}) {
  const toneClass =
    tone === "income"
      ? "text-primary-700"
      : tone === "expense"
        ? "text-danger"
        : "text-ink";
  // Subtle tone-tinted background, behind the icon chip
  const toneBg =
    tone === "income"
      ? "from-primary-50/70 dark:from-primary-tint"
      : tone === "expense"
        ? "from-red-50/60 dark:from-danger-tint"
        : "from-primary-50/40 dark:from-primary-tint";

  return (
    <Card className="relative overflow-hidden">
      <div
        className={clsx(
          "pointer-events-none absolute -right-12 -top-12 h-32 w-32 rounded-full bg-gradient-to-br to-transparent opacity-60 blur-2xl",
          toneBg
        )}
      />
      <div className="relative flex items-start justify-between">
        <div>
          <p className="text-xs uppercase tracking-wide text-ink-soft">{label}</p>
          <p className={clsx("mt-1 text-2xl font-semibold tabular-nums", toneClass)}>
            {numericValue !== undefined ? (
              <CountUp
                value={numericValue}
                format={format ?? ((n) => Math.round(n).toLocaleString())}
              />
            ) : (
              value
            )}
          </p>
          {hint && <p className="mt-1 text-xs text-ink-soft">{hint}</p>}
        </div>
        {icon && (
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-primary-50 text-primary-600 transition-transform duration-300 ease-smooth group-hover:scale-110 group-hover:rotate-3 dark:bg-primary-tint dark:text-primary-300">
            {icon}
          </div>
        )}
      </div>
    </Card>
  );
}

export function Button({
  children,
  variant = "primary",
  size = "md",
  className,
  type = "button",
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "outline" | "danger";
  size?: "sm" | "md" | "lg";
}) {
  const base =
    "group/btn relative inline-flex items-center justify-center gap-2 font-medium rounded-xl transition-all duration-200 ease-smooth focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300 focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:opacity-50 disabled:cursor-not-allowed active:translate-y-0";
  const sizes: Record<string, string> = {
    sm: "h-8 px-3 text-sm",
    md: "h-10 px-4 text-sm",
    lg: "h-11 px-5 text-base",
  };
  const variants: Record<string, string> = {
    primary:
      "bg-gradient-to-b from-primary-500 to-primary-600 text-white shadow-soft hover:from-primary-600 hover:to-primary-700 hover:-translate-y-0.5 hover:shadow-card-hover",
    ghost: "text-ink hover:bg-primary-50 hover:-translate-y-0.5",
    outline:
      "border border-primary-200 text-ink hover:bg-primary-50 hover:border-primary-300 hover:-translate-y-0.5",
    danger: "bg-danger text-white hover:opacity-90 hover:-translate-y-0.5",
  };
  return (
    <button type={type} className={clsx(base, sizes[size], variants[variant], className)} {...rest}>
      {children}
    </button>
  );
}

export function Input({
  className,
  ...rest
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={clsx(
        "h-10 w-full rounded-xl border border-primary-100 bg-surface px-3 text-sm text-ink placeholder:text-ink-soft transition-all duration-200 ease-smooth hover:border-primary-200 focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-200/60 dark:border-border",
        className
      )}
      {...rest}
    />
  );
}

export function Select({
  className,
  children,
  ...rest
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={clsx(
        "h-10 w-full appearance-none rounded-xl border border-primary-100 bg-surface px-3 pr-8 text-sm text-ink transition-all duration-200 ease-smooth hover:border-primary-200 focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-200/60 dark:border-border",
        // tiny chevron in the right padding zone
        "bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%2212%22 fill=%22none%22 stroke=%22%234B5A50%22 stroke-width=%222%22 stroke-linecap=%22round%22 stroke-linejoin=%22round%22><path d=%22M2 4l4 4 4-4%22/></svg>')] bg-[right_10px_center] bg-no-repeat dark:bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%2212%22 fill=%22none%22 stroke=%22%239aaaa1%22 stroke-width=%222%22 stroke-linecap=%22round%22 stroke-linejoin=%22round%22><path d=%22M2 4l4 4 4-4%22/></svg>')]",
        className
      )}
      {...rest}
    >
      {children}
    </select>
  );
}

export function Label({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1 block text-xs font-medium text-ink-soft">
      {children}
    </label>
  );
}

export function Badge({
  children,
  tone = "default",
  className,
}: {
  children: ReactNode;
  tone?: "default" | "primary" | "success" | "warn" | "danger";
  className?: string;
}) {
  const tones: Record<string, string> = {
    // New "primary" tone — used by the active-filter count badge on
    // /transactions and similar in-app chips. Sits between default
    // (low-contrast) and success (high-contrast) for a neutral
    // informational feel.
    primary: "bg-primary-50 text-primary-700 dark:bg-primary-tint dark:text-primary-300",
    default: "bg-primary-50 text-primary-700",
    success: "bg-primary-100 text-primary-700",
    warn: "bg-amber-50 text-amber-700",
    danger: "bg-red-50 text-red-700",
  };
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium transition-colors duration-200",
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export function ProgressBar({
  value,
  max,
  className,
}: {
  value: number;
  max: number;
  className?: string;
}) {
  const pct = max <= 0 ? 0 : Math.min(100, Math.max(0, (value / max) * 100));
  const tone =
    pct >= 100 ? "bg-danger" : pct >= 85 ? "bg-warning" : "bg-primary-500";
  return (
    <div className={clsx("h-2 w-full overflow-hidden rounded-full bg-primary-50", className)}>
      <div
        className={clsx(
          "h-full rounded-full transition-all duration-700 ease-smooth",
          tone
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
