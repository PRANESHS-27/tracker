import { type ReactNode } from "react";
import clsx from "clsx";
import { AlertCircle } from "lucide-react";
import { CountUp } from "./CountUp";
import { RollingNumber } from "./RollingNumber";

/* ---------------------------------------------------------------------------
 * Primitives
 * ---------------------------------------------------------------------------
 * The shared visual vocabulary of the app. Every consumer uses one of
 * these for buttons, inputs, cards, badges, and KPI tiles. Keeping the
 * API stable (and the new behavior opt-in via new props) means the
 * page-level redesign can land without touching every call site.
 *
 * Major changes from the previous version:
 *   - Card: new `tone` prop (`default` | `elevated` | `outline`) so
 *     pages can ask for a more prominent surface without inline classes.
 *   - Button: new `loading` and `icon` props, and a `press` animation
 *     on every click. The `ghost` variant now uses `hover:bg-primary-
 *     tint` in both light and dark modes.
 *   - Input / Select: new `error` prop and a unified `.focus-ring-soft`
 *     focus treatment. Date inputs get a min-height and themed indicator.
 *   - Label: new `required` prop that adds an accent-amber asterisk.
 *   - Badge: new `accent` and `subtle` tones.
 *   - KpiCard: new `display` prop that uses `font-display` for the
 *     big-number hero, and routes the value through `RollingNumber`
 *     for a count-up animation.
 *   - ProgressBar: new `size` prop and an animated fill.
 * ---------------------------------------------------------------------------
 */

export function Card({
  children,
  className,
  title,
  action,
  interactive = false,
  tone = "default",
}: {
  children: ReactNode;
  className?: string;
  title?: ReactNode;
  action?: ReactNode;
  /** When true, the card lifts on hover with a smooth shadow transition. */
  interactive?: boolean;
  /** `default` = white surface + layered shadow. `elevated` = surface-2
   *  bg + stronger shadow. `outline` = transparent bg, no shadow. */
  tone?: "default" | "elevated" | "outline";
}) {
  const surface =
    tone === "elevated"
      ? "bg-bg-soft shadow-card"
      : tone === "outline"
        ? "bg-transparent shadow-none"
        : "bg-surface";
  return (
    <div
      className={clsx(
        "group relative overflow-hidden rounded-2xl border border-border transition-colors duration-300 ease-out-expo",
        surface,
        interactive && "card-interactive cursor-default",
        className
      )}
    >
      {/* Top accent line that brightens on hover for interactive cards.
       * Slightly thicker than before (1.5px) and the gradient spans a
       * wider range for a more visible cue. */}
      <div
        className={clsx(
          "pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-primary-300/0 to-transparent transition-opacity duration-300",
          interactive && "via-primary-300/70 opacity-0 group-hover:opacity-100"
        )}
      />
      {(title || action) && (
        <div className="flex items-center justify-between px-5 pt-5">
          {title && (
            typeof title === "string"
              ? <h3 className="text-base font-semibold text-ink">{title}</h3>
              : <h3 className="text-base font-semibold text-ink">{title}</h3>
          )}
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
  /** Display variant — uses Fraunces (font-display) for the value.
   *  Pairs with `RollingNumber` for a count-up + odometer-roll effect. */
  display = false,
  /** Disable the rolling animation even if `display` is true. Useful
   *  for small cards where the roll would be too noisy. */
  roll = true,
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
  display?: boolean;
  roll?: boolean;
}) {
  const toneClass =
    tone === "income"
      ? "text-primary-700 dark:text-primary-300"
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

  // Pick the number renderer: RollingNumber for `display` cards, CountUp
  // for everything else. Both respect prefers-reduced-motion internally.
  const numberRenderer = (n: number) => {
    if (format) {
      return <CountUp value={n} format={format} />;
    }
    if (display && roll) {
      return <RollingNumber value={n} />;
    }
    return <CountUp value={n} format={(x) => Math.round(x).toLocaleString()} />;
  };

  return (
    <Card className="relative overflow-hidden" interactive>
      <div
        className={clsx(
          "pointer-events-none absolute -right-12 -top-12 h-32 w-32 rounded-full bg-gradient-to-br to-transparent opacity-60 blur-2xl",
          toneBg
        )}
      />
      <div className="relative flex items-start justify-between">
        <div>
          <p className="text-xs uppercase tracking-wide text-ink-soft">{label}</p>
          <p
            className={clsx(
              "mt-1 font-semibold tabular-nums",
              display ? "font-display text-3xl tracking-tight" : "text-2xl",
              toneClass
            )}
          >
            {numericValue !== undefined ? numberRenderer(numericValue) : value}
          </p>
          {hint && <p className="mt-1 text-xs text-ink-soft">{hint}</p>}
        </div>
        {icon && (
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-primary-50 text-primary-600 transition-transform duration-300 ease-spring group-hover:scale-110 group-hover:rotate-3 dark:bg-primary-tint dark:text-primary-300">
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
  loading = false,
  icon = false,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "outline" | "danger";
  size?: "sm" | "md" | "lg";
  /** Show a small spinning ring and disable the button. */
  loading?: boolean;
  /** Square icon-only button. Pairs with the `size` prop. */
  icon?: boolean;
}) {
  // Explicit transition list (transform, color, background, border,
  // shadow, opacity). `transition-all` would also include width, height,
  // padding, and margin — the browser then has to evaluate those on
  // every state change for every Button on screen. Listing just the
  // properties we actually animate keeps the per-frame work to the
  // minimum the visual style needs.
  const base =
    "group/btn relative inline-flex items-center justify-center gap-2 font-medium rounded-xl transition-[transform,background-color,border-color,color,box-shadow,opacity] duration-200 ease-smooth focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300 focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.97]";
  const sizes: Record<string, string> = {
    sm: "h-8 px-3 text-sm",
    md: "h-10 px-4 text-sm",
    lg: "h-11 px-5 text-base",
  };
  const variants: Record<string, string> = {
    primary:
      "bg-gradient-to-b from-primary-500 to-primary-600 text-white shadow-soft hover:from-primary-600 hover:to-primary-700 hover:-translate-y-0.5 hover:shadow-card-hover",
    ghost:
      "text-ink hover:bg-primary-tint hover:-translate-y-0.5 dark:hover:bg-primary-tint",
    outline:
      "border border-primary-200 text-ink hover:bg-primary-tint hover:border-primary-300 hover:-translate-y-0.5",
    danger: "bg-danger text-white hover:opacity-90 hover:-translate-y-0.5",
  };
  const iconClass = icon
    ? size === "sm"
      ? "h-8 w-8 px-0"
      : size === "lg"
        ? "h-11 w-11 px-0"
        : "h-9 w-9 px-0"
    : "";
  return (
    <button
      type={type}
      className={clsx(base, sizes[size], variants[variant], iconClass, className)}
      disabled={rest.disabled || loading}
      {...rest}
    >
      {loading && (
        <span
          aria-hidden
          className="h-4 w-4 animate-spin-slow rounded-full border-2 border-current border-t-transparent"
        />
      )}
      <span className={clsx("inline-flex items-center gap-2", loading && "opacity-80")}>
        {children}
      </span>
    </button>
  );
}

export function Input({
  className,
  error,
  ...rest
}: React.InputHTMLAttributes<HTMLInputElement> & {
  /** Show a danger-tinted border and a small hint line below the field. */
  error?: string;
}) {
  return (
    <div className="w-full">
      <input
        className={clsx(
          "h-10 w-full rounded-xl border bg-surface px-3 text-sm text-ink placeholder:text-ink-soft focus-ring-soft hover:border-primary-200",
          error
            ? "border-danger focus-visible:border-danger"
            : "border-border",
          rest.type === "date" ? "min-h-[40px]" : "",
          className
        )}
        {...rest}
      />
      {error && (
        <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-danger">
          <AlertCircle className="h-3 w-3" />
          {error}
        </p>
      )}
    </div>
  );
}

export function Select({
  className,
  children,
  error,
  ...rest
}: React.SelectHTMLAttributes<HTMLSelectElement> & {
  error?: string;
}) {
  return (
    <div className="w-full">
      <select
        className={clsx(
          "h-10 w-full appearance-none rounded-xl border bg-surface px-3 pr-8 text-sm text-ink focus-ring-soft hover:border-primary-200",
          error
            ? "border-danger focus-visible:border-danger"
            : "border-border",
          // tiny chevron in the right padding zone
          "bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%2212%22 fill=%22none%22 stroke=%22%234B5A50%22 stroke-width=%222%22 stroke-linecap=%22round%22 stroke-linejoin=%22round%22><path d=%22M2 4l4 4 4-4%22/></svg>')] bg-[right_10px_center] bg-no-repeat dark:bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%2212%22 fill=%22none%22 stroke=%22%239aaaa1%22 stroke-width=%222%22 stroke-linecap=%22round%22 stroke-linejoin=%22round%22><path d=%22M2 4l4 4 4-4%22/></svg>')]",
          className
        )}
        {...rest}
      >
        {children}
      </select>
      {error && (
        <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-danger">
          <AlertCircle className="h-3 w-3" />
          {error}
        </p>
      )}
    </div>
  );
}

export function Label({
  children, htmlFor, required,
}: {
  children: ReactNode;
  htmlFor?: string;
  /** Show a small accent-amber asterisk after the label text. */
  required?: boolean;
}) {
  return (
    <label htmlFor={htmlFor} className="mb-1 block text-xs font-medium text-ink-soft">
      {children}
      {required && <span className="ml-0.5 text-accent-amber">*</span>}
    </label>
  );
}

export function Badge({
  children,
  tone = "default",
  className,
}: {
  children: ReactNode;
  tone?: "default" | "primary" | "success" | "warn" | "danger" | "accent" | "subtle";
  className?: string;
}) {
  const tones: Record<string, string> = {
    // Existing tones — kept identical to the pre-redesign badges so
    // call sites that pass these tones don't need to change.
    primary: "bg-primary-50 text-primary-700 dark:bg-primary-tint dark:text-primary-300",
    default: "bg-primary-50 text-primary-700",
    success: "bg-primary-100 text-primary-700",
    warn: "bg-amber-50 text-amber-700",
    danger: "bg-red-50 text-red-700",
    // New tones — `accent` uses the plum palette for "good vibe" and
    // onboarding hints; `subtle` is a low-emphasis neutral.
    accent: "bg-accent-plum-tint text-accent-plum",
    subtle: "border border-border text-ink-soft",
  };
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium transition-colors duration-200",
        tone === "subtle" ? "" : tones[tone] ?? tones.default,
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
  size = "md",
}: {
  value: number;
  max: number;
  className?: string;
  /** `sm` = 6px tall, `md` = 8px tall. `md` is the default. */
  size?: "sm" | "md";
}) {
  const pct = max <= 0 ? 0 : Math.min(100, Math.max(0, (value / max) * 100));
  const tone =
    pct >= 100 ? "bg-danger" : pct >= 85 ? "bg-warning" : "bg-primary-500";
  const heightClass = size === "sm" ? "h-1.5" : "h-2";
  return (
    <div
      className={clsx(
        "w-full overflow-hidden rounded-full bg-primary-50/80 dark:bg-surface-2",
        heightClass,
        className
      )}
    >
      <div
        className={clsx(
          "h-full rounded-full transition-all duration-700 ease-out-expo",
          tone
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
