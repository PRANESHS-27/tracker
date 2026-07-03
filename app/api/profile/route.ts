import { NextResponse } from "next/server";
import { getCurrentProfile, updateProfile } from "@/lib/profile";
import type { CurrencyCode } from "@/types";

// Programmatic access to the current user's profile. Most flows use the
// Server Action in lib/profile.ts; this exists for external integrations.
export async function GET() {
  const profile = await getCurrentProfile();
  if (!profile) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  return NextResponse.json({ profile });
}

export async function PATCH(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const patch = (body ?? {}) as {
    displayName?: string;
    avatarColor?: string;
    currency?: CurrencyCode;
    monthlyIncomeMinor?: number;
  };
  const res = await updateProfile(patch);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  return NextResponse.json({ profile: res.profile });
}
