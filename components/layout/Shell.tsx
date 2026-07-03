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
  const materializer = isAuthPage ? null : <RecurringMaterializer />;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (pathname && AUTH_ROUTES.has(pathname)) {
    return <>{children}</>;
  }

  return (
    <div className="flex min-h-screen bg-bg">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar currency={currency} onCurrencyChange={setCurrency} elevated={scrolled} />
        <main
          key={pathname}
          className="flex-1 animate-enter px-4 pb-24 pt-6 md:px-8 md:pb-10"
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

function RecurringMaterializer() {
  useRecurringRules();
  return null;
}
