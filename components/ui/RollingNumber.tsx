"use client";
import { ReactNode, useEffect, useRef, useState } from "react";

/* ---------------------------------------------------------------------------
 * RollingNumber
 * ---------------------------------------------------------------------------
 * Renders a number that "rolls" into place, odometer-style. Each digit
 * position animates independently with a CSS `translateY` between
 * successive digit heights, so the eye perceives a smooth roll rather
 * than a plain tween.
 *
 *   1. We `useState` to track the displayed (animated) numeric value.
 *   2. A `requestAnimationFrame` loop interpolates from the previous
 *      value to the new one using an expo-out easing.
 *   3. We render the display value as a string and split it into digit
 *      runs. For each run, every digit position is an absolutely-
 *      positioned stack of 0-9, and we `translateY` the stack by
 *      `-digit * 1.1em` to land on the right digit.
 *
 * Why not just call `CountUp` and overlay a roll on top? Two reasons:
 *   1. The two timings (the value tween and the per-digit slide) need
 *      to share the same easing, but at different speeds — the value
 *      tween runs at 700ms, the per-digit roll is locked to 400ms.
 *   2. The remount-keyed approach lets each digit position replay the
 *      slide animation only when the integer part actually changes
 *      (not on every frame of the tween), so the user sees a clean
 *      "click" instead of a blur.
 *
 * Reduced motion: when `prefers-reduced-motion: reduce` is set, we
 * skip the animation entirely and render the final value.
 * ---------------------------------------------------------------------------
 */

const DIGITS = "0123456789";
const ROLL_MS = 400;        // per-digit slide duration
const VALUE_MS = 700;       // value-tween duration

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

function rollKey(value: number) {
  return Math.floor(value);
}

export function RollingNumber({
  value,
  decimals = 0,
  duration = VALUE_MS,
  prefix = "",
  suffix = "",
  className,
  format,
}: {
  value: number;
  /** Number of decimals to show. The fractional part does NOT roll. */
  decimals?: number;
  /** Total tween duration. The per-digit slide is locked to ROLL_MS. */
  duration?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
  /** Optional formatter for the final value (after tween). Useful for
   *  currency symbols, thousands separators, etc. */
  format?: (n: number) => ReactNode;
}) {
  const reduced = usePrefersReducedMotion();
  const [display, setDisplay] = useState(reduced ? value : rollKey(value));
  const fromRef = useRef(display);
  const startRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  // Ref to the root span. We observe it with an IntersectionObserver so
  // the rolling animation doesn't run while the card is off-screen
  // (e.g. scrolled below the fold). The dashboard renders 6 KpiCards
  // and the insights page renders a handful more — each was firing its
  // own 700ms RAF loop on every value change, even when invisible.
  const rootRef = useRef<HTMLSpanElement | null>(null);
  const visibleRef = useRef(true);
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    // Start as visible so the very first paint still animates. The
    // observer flips it false on the first intersection callback.
    visibleRef.current = true;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          visibleRef.current = entry.isIntersecting;
        }
      },
      { rootMargin: "0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (reduced) {
      setDisplay(value);
      return;
    }
    // Off-screen: skip the loop entirely. Snap to the final value so
    // when the user scrolls back into view the number is already
    // correct, and the next value change (when visible again) will
    // animate normally.
    if (!visibleRef.current) {
      setDisplay(rollKey(value));
      fromRef.current = rollKey(value);
      return;
    }
    fromRef.current = display;
    startRef.current = null;
    const target = rollKey(value);

    const tick = (ts: number) => {
      if (startRef.current === null) startRef.current = ts;
      const elapsed = ts - startRef.current;
      const t = Math.min(1, elapsed / duration);
      // expo-out easing
      const eased = 1 - Math.pow(1 - t, 3);
      const current = fromRef.current + (target - fromRef.current) * eased;
      setDisplay(current);
      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        setDisplay(target);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, duration, reduced]);

  // If a custom format is provided, just use the existing CountUp-style
  // tween (no roll). The roll effect is only worth the complexity for
  // plain decimal numbers — currency strings should use format().
  const fixed = format ? format(value) : null;
  if (fixed != null) {
    return <span ref={rootRef} className={className}>{fixed}</span>;
  }

  const intPart = Math.trunc(display);
  const sign = intPart < 0 ? "-" : "";
  const intStr = Math.abs(intPart).toString();
  const decStr = decimals > 0
    ? Math.abs(value).toFixed(decimals).split(".")[1]
    : null;

  return (
    <span ref={rootRef} className={className}>
      {prefix}
      {sign}
      {intStr.split("").map((d, i) => (
        <RollDigit
          key={i}
          currentDigit={Number(d)}
          ms={ROLL_MS}
        />
      ))}
      {decStr && (
        <>
          <span>.</span>
          <span>{decStr}</span>
        </>
      )}
      {suffix}
    </span>
  );
}

/* ---------------------------------------------------------------------------
 * RollDigit
 * ---------------------------------------------------------------------------
 * A single digit position rendered as a vertical stack of 0-9, with an
 * overflow-hidden window. We `translateY` the stack by
 * `-digit * 1.1em` to land on the right digit. The 1.1em step is
 * slightly larger than 1em so adjacent digits have a little breathing
 * room at the seam.
 *
 * The `key={currentDigit}` on the inner stack is the magic: when the
 * integer digit changes, React remounts that stack, the transition
 * fires from `translateY(0)` to its target, and we get a clean
 * "click" without touching refs.
 * ---------------------------------------------------------------------------
 */
function RollDigit({
  currentDigit,
  ms = ROLL_MS,
}: {
  currentDigit: number;
  ms?: number;
}) {
  return (
    <span
      aria-hidden
      className="relative inline-block h-[1.1em] w-[0.62em] overflow-hidden align-baseline"
      style={{ verticalAlign: "baseline" }}
    >
      <span
        key={currentDigit}
        className="absolute inset-0 flex flex-col"
        style={{
          transform: `translateY(-${currentDigit * 1.1}em)`,
          transition: `transform ${ms}ms cubic-bezier(0.16, 1, 0.3, 1)`,
          willChange: "transform",
        }}
      >
        {DIGITS.split("").map((d) => (
          <span key={d} className="block h-[1.1em] leading-[1.1em]">
            {d}
          </span>
        ))}
      </span>
    </span>
  );
}
