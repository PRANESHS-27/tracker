"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSupabaseServer } from "./supabaseServer";
import { getSupabaseAdmin } from "./supabaseAdmin";

export async function signOutAction() {
  const supabase = getSupabaseServer();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}

// Deletes the current user's account using the service role key so we can
// also drop the auth.users row (which cascades to profiles and the four
// data tables). Requires the SUPABASE_SERVICE_ROLE_KEY env var.
export async function deleteAccountAction() {
  const server = getSupabaseServer();
  const { data: { user } } = await server.auth.getUser();
  if (!user) {
    revalidatePath("/", "layout");
    redirect("/login");
  }
  const admin = getSupabaseAdmin();
  const { error } = await admin.auth.admin.deleteUser(user!.id);
  if (error) {
    return { ok: false as const, error: error.message };
  }
  revalidatePath("/", "layout");
  redirect("/login");
}
