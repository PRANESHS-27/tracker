"use client";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { CurrencyCode } from "@/types";
import { setRepository } from "@/lib/repository";
import { localRepo } from "@/lib/localRepo";
import { useAuth } from "@/components/auth/AuthProvider";

const CurrencyContext = createContext<{
  currency: CurrencyCode;
  setCurrency: (c: CurrencyCode) => void;
} | null>(null);

export function CurrencyProvider({ children }: { children: React.ReactNode }) {
  const auth = useAuth();
  const [currency, setCurrencyState] = useState<CurrencyCode>("INR");

  // Seed the local repository once on mount. The auth provider swaps in the
  // Supabase repo on sign-in; we keep this as a safety net.
  useEffect(() => {
    setRepository(localRepo);
  }, []);

  // Mirror the user's profile currency into the context whenever it loads.
  useEffect(() => {
    if (auth.profile?.currency) setCurrencyState(auth.profile.currency);
  }, [auth.profile?.currency]);

  const value = useMemo(
    () => ({
      currency,
      setCurrency: (c: CurrencyCode) => {
        setCurrencyState(c);
        auth.setCurrency(c);
      },
    }),
    [currency, auth]
  );

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency() {
  const ctx = useContext(CurrencyContext);
  if (!ctx) throw new Error("useCurrency must be used inside CurrencyProvider");
  return ctx;
}
