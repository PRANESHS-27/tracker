"use client";
import clsx from "clsx";

function initialsOf(name: string): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

// Stable, accessible color from a string (used when no explicit color is set).
function colorFromString(s: string): string {
  const palette = [
    "#1F9D55", "#0F6630", "#16823F", "#3FB46A",
    "#E0A82E", "#D24B4B", "#0B4A23", "#4B5A50",
  ];
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return palette[Math.abs(h) % palette.length];
}

export function Avatar({
  name,
  color,
  size = "md",
  className,
}: {
  name: string;
  color?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const sizeClass =
    size === "sm" ? "h-8 w-8 text-xs" : size === "lg" ? "h-24 w-24 text-2xl" : "h-10 w-10 text-sm";
  const bg = color ?? colorFromString(name || "?");
  return (
    <span
      className={clsx(
        "inline-grid place-items-center rounded-full font-semibold text-white shadow-soft ring-2 ring-white transition-transform duration-300 ease-spring hover:scale-105",
        sizeClass,
        className
      )}
      style={{
        background: `linear-gradient(135deg, ${bg} 0%, ${shade(bg, -18)} 100%)`,
      }}
      aria-label={name}
      title={name}
    >
      {initialsOf(name)}
    </span>
  );
}

// Darken a hex color by `amount` (-100..100). Used for the avatar gradient
// — gives the chip a subtle 3D look without changing the underlying color.
function shade(hex: string, amount: number): string {
  const m = hex.replace("#", "");
  if (m.length !== 6) return hex;
  const num = parseInt(m, 16);
  let r = (num >> 16) + amount;
  let g = ((num >> 8) & 0xff) + amount;
  let b = (num & 0xff) + amount;
  r = Math.max(0, Math.min(255, r));
  g = Math.max(0, Math.min(255, g));
  b = Math.max(0, Math.min(255, b));
  return "#" + ((r << 16) | (g << 8) | b).toString(16).padStart(6, "0");
}
