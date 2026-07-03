import "./globals.css";
import type { Metadata } from "next";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { AuthGate } from "@/components/auth/AuthGate";
import { CurrencyProvider } from "@/components/layout/CurrencyProvider";
import { Shell } from "@/components/layout/Shell";
import { ThemeProvider } from "@/components/layout/ThemeProvider";

export const metadata: Metadata = {
  title: "Mintly — Personal Finance",
  description: "Track spending, manage loans, and plan investments in real time.",
};

/* ---------------------------------------------------------------------------
 * themeBootstrap
 * ---------------------------------------------------------------------------
 * Runs synchronously before the first paint to apply the user's theme
 * preference. Without this, the page would briefly render in the wrong
 * theme (FOUC) on every hard refresh, because the React tree only mounts
 * after the HTML is parsed and the stylesheet is loaded.
 *
 * Reads the same `mintly:theme:v1` localStorage key that
 * components/layout/ThemeProvider.tsx writes, so they never disagree.
 *
 * Wrapped in try/catch so a Safari private-mode or quota-exceeded error
 * can't take down the page — worst case the user gets the default light
 * theme and the ThemeProvider can fix it on the first interaction.
 * ---------------------------------------------------------------------------
 */
const themeBootstrap = `(function(){try{var s=localStorage.getItem("mintly:theme:v1");var m=s?JSON.parse(s).mode:"system";var d=m==="dark"||(m==="system"&&window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches);if(d)document.documentElement.classList.add("dark");}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // `suppressHydrationWarning` because the pre-paint script may add the
    // `dark` class to <html> before React hydrates. React would otherwise
    // warn that the server-rendered className doesn't match the client one.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootstrap }} />
      </head>
      <body>
        {/* ThemeProvider sits at the top of the tree so any descendant
         * (including the topbar's <ThemeToggle />) can read the live
         * theme state. */}
        <ThemeProvider>
          <AuthProvider>
            <CurrencyProvider>
              <AuthGate>
                <Shell>{children}</Shell>
              </AuthGate>
            </CurrencyProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
