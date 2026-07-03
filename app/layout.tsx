import "./globals.css";
import type { Metadata } from "next";
import { Inter, Fraunces } from "next/font/google";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { AuthGate } from "@/components/auth/AuthGate";
import { CurrencyProvider } from "@/components/layout/CurrencyProvider";
import { Shell } from "@/components/layout/Shell";
import { ThemeProvider } from "@/components/layout/ThemeProvider";

/* ---------------------------------------------------------------------------
 * Fonts
 * ---------------------------------------------------------------------------
 * Inter — primary UI font, loaded with display swap so we never see a
 * fallback flash. We pull a single weight range (400-700) and expose the
 * font as a CSS variable that tailwind.config.ts binds to `font-sans`.
 *
 * Fraunces — serif display font used for the dashboard's "big number"
 * hero, page titles, and the AI Summary headline. Loaded with the same
 * swap behavior. Bound to `font-display`.
 *
 * Both fonts are subset to Latin so the CSS payload stays small. We rely
 * on `next/font/google`'s automatic self-hosting — no runtime Google
 * Fonts request, no FOUT.
 * ---------------------------------------------------------------------------
 */
const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});
const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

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
    <html lang="en" className={`${inter.variable} ${fraunces.variable}`} suppressHydrationWarning>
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
