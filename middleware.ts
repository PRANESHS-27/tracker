import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseMiddleware } from "@/lib/supabaseMiddleware";

/**
 * Edge middleware. Runs before every page render. Its job:
 *   1. Refresh the Supabase session cookie (so it doesn't expire mid-use)
 *   2. Redirect signed-out users away from protected routes to /login
 *
 * Public routes (no auth required):
 *   /login, /signup, /auth/callback, /api/*
 *   static assets and Next.js internals are excluded by the matcher.
 *
 * Everything else requires a valid Supabase session — we check for the
 * presence of a user via getUser(). If there's no user, we redirect to
 * /login. If Supabase itself is unreachable, we let the request through
 * (AuthGate's client-side check will handle the UX).
 */
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Public paths bypass the auth check.
  if (
    pathname === "/login" ||
    pathname === "/signup" ||
    pathname.startsWith("/auth/") ||
    pathname.startsWith("/api/")
  ) {
    // Even on public paths we want a fresh session cookie so the user
    // is recognized after they sign in.
    const { res } = getSupabaseMiddleware(req);
    return res;
  }

  const { supabase, res } = getSupabaseMiddleware(req);
  if (!supabase) {
    // No env vars → local-only mode. Let the request through.
    return res;
  }

  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      const loginUrl = req.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.search = "";
      return NextResponse.redirect(loginUrl);
    }
  } catch {
    // Supabase unreachable. Let the request through — the client-side
    // AuthGate + watchdog will handle it. We don't want a network blip
    // to lock the user out of /login itself.
  }
  return res;
}

/**
 * Limit middleware to the routes that need it. Static assets, _next/*,
 * and favicon.ico are excluded so we don't add overhead to every image.
 */
export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico, robots.txt, sitemap.xml
     */
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
