import { createClient } from "@supabase/supabase-js";

// Server-only admin client (service role key). NEVER import this from a
// "use client" file. Use only in Server Actions / Route Handlers for tasks
// that need to bypass RLS (e.g. deleting a user account).
export function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error(
      "Supabase admin env vars are missing. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local."
    );
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
