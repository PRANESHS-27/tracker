"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import clsx from "clsx";
import { ChevronDown, LogOut, Monitor, Moon, Settings, Sun, User as UserIcon } from "lucide-react";
import { useAuth } from "./AuthProvider";
import { Avatar } from "./Avatar";
import { signOutAction } from "@/lib/authActions";
import { useTheme, type ThemeMode } from "@/components/layout/ThemeProvider";

export function ProfileDropdown() {
  const { user, profile, signOut, configured } = useAuth();
  const { mode, setMode, resolved } = useTheme();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!user || !profile) {
    return (
      <Link
        href="/login"
        className="inline-flex h-9 items-center gap-2 rounded-xl border border-primary-200 px-3 text-sm font-medium text-ink transition-all duration-200 ease-smooth hover:-translate-y-0.5 hover:bg-primary-50 hover:shadow-soft"
      >
        <UserIcon className="h-4 w-4 text-primary-600" />
        Sign in
      </Link>
    );
  }

  const onSignOut = async () => {
    setOpen(false);
    if (configured) {
      await signOutAction();
    } else {
      await signOut();
      router.replace("/login");
      router.refresh();
    }
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="group inline-flex items-center gap-2 rounded-xl border border-transparent p-1 pr-2 text-sm transition-all duration-200 ease-smooth hover:-translate-y-0.5 hover:border-primary-100 hover:bg-bg hover:shadow-soft"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <Avatar
          name={profile.displayName}
          color={profile.avatarColor}
          size="sm"
        />
        <span className="hidden max-w-[10rem] truncate font-medium text-ink sm:inline-block">
          {profile.displayName}
        </span>
        <ChevronDown
          className={clsx(
            "h-4 w-4 text-ink-soft transition-transform duration-200 ease-smooth",
            open && "rotate-180 text-primary-600"
          )}
        />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-2 w-64 origin-top-right overflow-hidden rounded-2xl border border-border bg-bg shadow-card-hover animate-slide-down"
        >
          <div className="flex items-center gap-3 border-b border-border bg-gradient-to-br from-primary-tint to-bg p-3">
            <Avatar name={profile.displayName} color={profile.avatarColor} size="md" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">{profile.displayName}</p>
              <p className="truncate text-xs text-ink-soft">{profile.email}</p>
            </div>
          </div>
          <div className="p-1">
            <Link
              href="/profile"
              onClick={() => setOpen(false)}
              className="group/item flex w-full items-center gap-2 rounded-xl border-l-4 border-transparent px-3 py-2 text-sm text-ink transition-all duration-200 ease-smooth hover:border-primary-500 hover:bg-primary-tint hover:translate-x-0.5"
            >
              <Settings className="h-4 w-4 text-primary-600 transition-transform duration-200 group-hover/item:rotate-45" />
              Profile & preferences
            </Link>

            {/* Theme picker — mirrors the topbar ThemeToggle, but as a
             * stacked list inside the menu. Three buttons, the active
             * one is highlighted with a primary-tint background and a
             * small dot. Reading from the same `useTheme()` context
             * keeps the two controls in sync. */}
            <div className="my-1 border-t border-border" />
            <p className="px-3 pb-1 pt-1 text-[10px] font-semibold uppercase tracking-wide text-ink-soft">
              Theme
            </p>
            <ThemeMenuItem
              mode="light"
              current={mode}
              resolved={resolved}
              onClick={() => setMode("light")}
              icon={<Sun className="h-4 w-4" />}
            />
            <ThemeMenuItem
              mode="dark"
              current={mode}
              resolved={resolved}
              onClick={() => setMode("dark")}
              icon={<Moon className="h-4 w-4" />}
            />
            <ThemeMenuItem
              mode="system"
              current={mode}
              resolved={resolved}
              onClick={() => setMode("system")}
              icon={<Monitor className="h-4 w-4" />}
            />

            <div className="my-1 border-t border-border" />
            <button
              type="button"
              onClick={onSignOut}
              className="group/item flex w-full items-center gap-2 rounded-xl border-l-4 border-transparent px-3 py-2 text-left text-sm text-danger transition-all duration-200 ease-smooth hover:border-danger hover:bg-danger-tint hover:translate-x-0.5"
            >
              <LogOut className="h-4 w-4 transition-transform duration-200 group-hover/item:-translate-x-0.5" />
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* One row in the theme picker. Kept local to this file because it
 * only makes sense in the context of the menu. The dot on the right
 * marks the currently-active mode. */
function ThemeMenuItem({
  mode,
  current,
  resolved,
  onClick,
  icon,
}: {
  mode: ThemeMode;
  current: ThemeMode;
  resolved: "light" | "dark";
  onClick: () => void;
  icon: React.ReactNode;
}) {
  // The "active" mode is the one the user has chosen. In `system` mode
  // we additionally show the resolved light/dark value as a small
  // "(using dark)" hint so the user knows what's painted right now.
  const isActive = current === mode;
  const subtitle =
    mode === "system"
      ? `Follow OS (currently ${resolved})`
      : mode === "dark"
        ? "Always dark"
        : "Always light";
  return (
    <button
      type="button"
      onClick={onClick}
      className={clsx(
        "group/item flex w-full items-center gap-2 rounded-xl border-l-4 border-transparent px-3 py-2 text-left text-sm transition-all duration-200 ease-smooth",
        isActive
          ? "border-primary-500 bg-primary-tint text-ink"
          : "text-ink-soft hover:border-primary-500 hover:bg-primary-tint hover:translate-x-0.5 hover:text-ink"
      )}
    >
      <span
        className={clsx(
          "transition-colors",
          isActive ? "text-primary-600" : "text-ink-soft"
        )}
      >
        {icon}
      </span>
      <span className="flex-1">
        <span className="block font-medium capitalize">{mode}</span>
        <span className="block text-[10px] text-ink-soft">{subtitle}</span>
      </span>
      {isActive && <span className="h-1.5 w-1.5 rounded-full bg-primary-600" aria-label="Active" />}
    </button>
  );
}
