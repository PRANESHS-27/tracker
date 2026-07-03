"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Sidebar, MobileNav } from "./Sidebar";
import { Topbar } from "./Topbar";
import { useCurrency } from "./CurrencyProvider";
import { useRecurringRules } from "@/hooks/useData";

/**
 * Auth routes get the bare page — no sidebar, no topbar, no mobile nav.
 * They each render their own backdrop and card, so the chrome would just
 * be noise. Everything else flows through the full app shell.
 */
const AUTH_ROUTES = new Set(["/login", "/signup"]);

export function Shell({ children }: { children: React.ReactNode }) {
  const { currency, setCurrency } = useCurrency();
  const [scrolled, setScrolled] = useState(false);
  const pathname = usePathname();
  const isAuthPage = pathname ? AUTH_ROUTES.has(pathname) : false;
  // Mount the rules hook once at the shell level (but only outside auth
  // pages) so the recurring-rule materializer runs on every page visit,
  // not only when the user is looking at /transactions. The hook
  // renders no UI — it just fires its mount-effect.
  const materializer = isAuthPage ? null : <RecurringMaterializer />;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (pathname && AUTH_ROUTES.has(pathname)) {
    // Auth pages own their own layout (gradient bg + centered card), so
    // we skip the shell entirely. The route group `(auth)` doesn't override
    // the root layout's `<Shell>`, so we have to short-circuit here.
    return <>{children}</>;
  }

  return (
    <div className="flex min-h-screen bg-bg">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar currency={currency} onCurrencyChange={setCurrency} elevated={scrolled} />
        <main
          key={pathname}
          className="flex-1 animate-fade-in-up px-4 pb-24 pt-6 md:px-8 md:pb-10"
          style={{ animationDelay: "60ms" }}
        >
          {children}
        </main>
        <MobileNav />
      </div>
      {materializer}
    </div>
  );
}

/* ---------------------------------------------------------------------------
 * RecurringMaterializer
 * ---------------------------------------------------------------------------
 * Headless component that mounts the recurring-rules hook on non-auth
 * pages. Lives in its own component so we can opt in/out via the
 * parent render path without violating the Rules of Hooks (the hook
 * call has to happen unconditionally on every render of THIS
 * component, which is fine because the parent decides whether this
 * component is in the tree at all).
 *
 * Returning `null` here means no DOM is rendered. The hook's
 * side-effect — `runDue` on mount — is what we want; the returned
 * `data` is ignored.
 * ---------------------------------------------------------------------------
 */
function RecurringMaterializer() {
  useRecurringRules();
  return null;
}
