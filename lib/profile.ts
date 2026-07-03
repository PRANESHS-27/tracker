"use server";
import { revalidatePath } from "next/cache";
import { getSupabaseServer } from "./supabaseServer";
import type { CurrencyCode, UserProfile } from "@/types";

type ProfileRow = {
  id: string;
  display_name: string;
  avatar_color: string | null;
  currency: string | null;
  monthly_income_minor: number | null;
};

function rowToProfile(row: ProfileRow, email: string): UserProfile {
  return {
    id: row.id,
    email,
    displayName: row.display_name,
    avatarColor: row.avatar_color ?? "#1F9D55",
    currency: (row.currency as CurrencyCode) ?? "INR",
    monthlyIncomeMinor: row.monthly_income_minor ?? 0,
  };
}

export async function getCurrentProfile(): Promise<UserProfile | null> {
  const supabase = getSupabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data, error } = await supabase
    .from("profiles")
    .select("id, display_name, avatar_color, currency, monthly_income_minor")
    .eq("id", user.id)
    .single();
  if (error || !data) return null;
  return rowToProfile(data as ProfileRow, user.email ?? "");
}

export async function updateProfile(patch: {
  displayName?: string;
  avatarColor?: string;
  currency?: CurrencyCode;
  monthlyIncomeMinor?: number;
}): Promise<{ ok: true; profile: UserProfile } | { ok: false; error: string }> {
  const supabase = getSupabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not signed in" };

  const update: Record<string, unknown> = {};
  if (patch.displayName !== undefined) update.display_name = patch.displayName;
  if (patch.avatarColor !== undefined) update.avatar_color = patch.avatarColor;
  if (patch.currency !== undefined) update.currency = patch.currency;
  if (patch.monthlyIncomeMinor !== undefined) update.monthly_income_minor = patch.monthlyIncomeMinor;

  const { data, error } = await supabase
    .from("profiles")
    .update(update)
    .eq("id", user.id)
    .select("id, display_name, avatar_color, currency, monthly_income_minor")
    .single();
  if (error || !data) return { ok: false, error: error?.message ?? "Update failed" };

  revalidatePath("/", "layout");
  return { ok: true, profile: rowToProfile(data as ProfileRow, user.email ?? "") };
}
