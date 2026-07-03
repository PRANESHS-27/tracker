import { NextResponse, type NextRequest } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";

/**
 * Edge-compatible Supabase client for middleware. Reads the auth cookie
 * and decides whether to redirect to /login.
 *
 * Why this exists: getSupabaseServer() uses next/headers, which only
 * works inside Server Components / Route Handlers. Middleware runs in
 * the Edge runtime, so it can't use those APIs — it gets the cookie
 * directly from the NextRequest.
 */
export function getSupabaseMiddleware(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) {
    // Without Supabase, we can't enforce auth at the edge. Return a
    // passthrough response so the page can render in local-only mode.
    return { supabase: null, res: NextResponse.next({ request: req }) };
  }

  let res = NextResponse.next({ request: req });

  const supabase = createServerClient(url, anon, {
    cookies: {
      get(name: string) {
        return req.cookies.get(name)?.value;
      },
      set(name: string, value: string, options: CookieOptions) {
        // The middleware needs to refresh the session cookie on every
        // request. We write to BOTH the request (so downstream sees it)
        // and the response (so the browser stores it).
        req.cookies.set({ name, value, ...options });
        res = NextResponse.next({ request: req });
        res.cookies.set({ name, value, ...options });
      },
      remove(name: string, options: CookieOptions) {
        req.cookies.set({ name, value: "", ...options });
        res = NextResponse.next({ request: req });
        res.cookies.set({ name, value: "", ...options });
      },
    },
  });

  return { supabase, res };
}
