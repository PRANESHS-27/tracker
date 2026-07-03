import clsx from "clsx";

/**
 * Shimmer placeholder used while data is loading or before paint.
 * Compose with Tailwind sizing/positioning utilities, e.g.
 *   <Skeleton className="h-4 w-32 rounded-md" />
 */
export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx("skeleton rounded-md", className)} aria-hidden />;
}
