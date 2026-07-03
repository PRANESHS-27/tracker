import { NextResponse } from "next/server";
import { getSupabaseServer } from "@/lib/supabaseServer";

// OAuth / magic-link callback. Exchanges the `code` query param for a
// session, then redirects to the app. Supabase sets the session cookie via
// the @supabase/ssr cookie adapter.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next") ?? "/";
  if (code) {
    const supabase = getSupabaseServer();
    await supabase.auth.exchangeCodeForSession(code);
  }
  return NextResponse.redirect(new URL(next, url.origin));
}
