"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Save, Trash2, LogOut, AlertTriangle } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { Avatar } from "@/components/auth/Avatar";
import { AVATAR_COLORS } from "@/lib/profileConstants";
import { updateProfile } from "@/lib/profile";
import { signOutAction, deleteAccountAction } from "@/lib/authActions";
import {
  Badge,
  Button,
  Card,
  Input,
  Label,
  Select,
} from "@/components/ui/Primitives";
import { useCurrency } from "@/components/layout/CurrencyProvider";
import { majorToMinor } from "@/lib/money";
import type { CurrencyCode } from "@/types";

export default function ProfilePage() {
  const { user, profile, refreshProfile, signOut, configured } = useAuth();
  const { currency, setCurrency } = useCurrency();
  const router = useRouter();

  // Identity
  const [displayName, setDisplayName] = useState(profile?.displayName ?? "");
  const [avatarColor, setAvatarColor] = useState(profile?.avatarColor ?? AVATAR_COLORS[0]);

  // Preferences
  const [prefCurrency, setPrefCurrency] = useState<CurrencyCode>(
    (profile?.currency as CurrencyCode) ?? currency
  );
  const [monthlyIncome, setMonthlyIncome] = useState(
    profile ? (profile.monthlyIncomeMinor / 100).toString() : "0"
  );

  const [savingIdentity, setSavingIdentity] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Keep local form state in sync if the profile finishes loading.
  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName);
    setAvatarColor(profile.avatarColor);
    setPrefCurrency(profile.currency as CurrencyCode);
    setMonthlyIncome((profile.monthlyIncomeMinor / 100).toString());
  }, [profile]);

  // Defensive: if the user got here without being signed in (e.g. the
  // middleware didn't redirect), show the same loading skeleton so we
  // don't flash a half-rendered form. In normal flow this never renders
  // because middleware bounces unauthenticated users to /login.
  if (!user) {
    return (
      <div className="grid min-h-[60vh] place-items-center text-sm text-ink-soft">
        Loading profile…
      </div>
    );
  }

  // Profile is still loading (or failed silently) — render the page shell
  // with empty/default values so the user can see the form, navigate away,
  // or sign out. The existing useEffect above will populate the fields the
  // moment `profile` arrives. Save buttons are disabled until the profile
  // is present, so we can't accidentally write partial data.
  if (!profile) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <h1 className="font-display text-3xl font-semibold tracking-tight text-ink">Profile</h1>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary-200 bg-primary-50 px-2.5 py-0.5 text-[11px] font-medium text-primary-700 dark:border-border dark:bg-primary-tint dark:text-primary-300">
            <span className="h-1.5 w-1.5 animate-pulse-slow rounded-full bg-primary-500" />
            Loading your profile…
          </span>
        </div>
        <p className="text-sm text-ink-soft">
          We&apos;re fetching your details from the server. The form below will
          fill in momentarily.
        </p>
        <Card title="Identity">
          <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center">
            <Avatar name="" color="#1F9D55" size="lg" />
            <div className="flex-1 space-y-4">
              <div>
                <Label htmlFor="name">Display name</Label>
                <Input id="name" value="" disabled placeholder="Your name" />
              </div>
              <div>
                <Label>Email</Label>
                <p className="text-sm text-ink-soft">
                  {user.email ?? ""}{" "}
                  <Badge tone="default">read-only</Badge>
                </p>
              </div>
              <Button disabled>
                <Save className="h-4 w-4" />
                Save changes
              </Button>
            </div>
          </div>
        </Card>
        <Card title="Preferences">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="cur">Default currency</Label>
              <Select id="cur" value={currency} disabled>
                <option value="INR">₹ — Indian Rupee</option>
                <option value="USD">$ — US Dollar</option>
                <option value="EUR">€ — Euro</option>
                <option value="GBP">£ — British Pound</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="inc">Monthly income</Label>
              <Input id="inc" type="number" value="0" disabled />
            </div>
          </div>
          <div className="mt-4">
            <Button disabled>
              <Save className="h-4 w-4" />
              Save preferences
            </Button>
          </div>
        </Card>
        <Card title="Session">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium text-ink">Sign out</p>
              <p className="text-xs text-ink-soft">
                You can sign back in any time. Your data stays safe.
              </p>
            </div>
            <Button
              variant="outline"
              onClick={async () => {
                if (configured) {
                  await signOutAction();
                } else {
                  await signOut();
                  router.replace("/login");
                  router.refresh();
                }
              }}
            >
              <LogOut className="h-4 w-4" /> Sign out
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const showToast = (kind: "ok" | "err", text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => setToast(null), 2500);
  };

  const saveIdentity = async () => {
    if (!displayName.trim()) {
      showToast("err", "Display name can't be empty");
      return;
    }
    setSavingIdentity(true);
    const res = await updateProfile({
      displayName: displayName.trim(),
      avatarColor,
    });
    setSavingIdentity(false);
    if (!res.ok) {
      showToast("err", res.error);
      return;
    }
    await refreshProfile();
    showToast("ok", "Profile updated");
  };

  const savePreferences = async () => {
    const inc = Number(monthlyIncome);
    if (!isFinite(inc) || inc < 0) {
      showToast("err", "Monthly income must be a non-negative number");
      return;
    }
    setSavingPrefs(true);
    const res = await updateProfile({
      currency: prefCurrency,
      monthlyIncomeMinor: majorToMinor(inc, prefCurrency),
    });
    setSavingPrefs(false);
    if (!res.ok) {
      showToast("err", res.error);
      return;
    }
    // Reflect the new currency immediately in the topbar selector.
    setCurrency(prefCurrency);
    await refreshProfile();
    showToast("ok", "Preferences saved");
  };

  const onSignOut = async () => {
    if (configured) {
      await signOutAction();
    } else {
      await signOut();
      router.replace("/login");
      router.refresh();
    }
  };

  const onDelete = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    const res = await deleteAccountAction();
    if (res && !res.ok) {
      showToast("err", res.error);
    }
  };

  return (
    <div className="space-y-6">
      {toast && (
        <div
          className={`fixed right-4 top-20 z-50 rounded-xl border px-4 py-2 text-sm shadow-soft ${
            toast.kind === "ok"
              ? "border-primary-200 bg-surface text-primary-700 dark:bg-primary-tint dark:text-primary-300"
              : "border-red-200 bg-red-50 text-red-700 dark:bg-danger-tint"
          }`}
          role="status"
        >
          {toast.text}
        </div>
      )}

      <div>
        <h1 className="text-2xl font-semibold text-ink">Profile</h1>
        <p className="text-sm text-ink-soft">
          Manage how you appear and your default preferences.
        </p>
      </div>

      <Card title="Identity">
        <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center">
          <Avatar name={displayName || profile.displayName} color={avatarColor} size="lg" />
          <div className="flex-1 space-y-4">
            <div>
              <Label htmlFor="name">Display name</Label>
              <Input
                id="name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Your name"
              />
            </div>
            <div>
              <Label>Avatar color</Label>
              <div className="mt-1 flex flex-wrap gap-2">
                {AVATAR_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setAvatarColor(c)}
                    className={`h-8 w-8 rounded-full border-2 transition ${
                      avatarColor === c
                        ? "border-ink scale-110"
                        : "border-transparent hover:scale-105"
                    }`}
                    style={{ background: c }}
                    aria-label={`Pick ${c}`}
                  />
                ))}
              </div>
            </div>
            <div>
              <Label>Email</Label>
              <p className="text-sm text-ink-soft">
                {profile.email}{" "}
                <Badge tone="default">read-only</Badge>
              </p>
            </div>
            <Button onClick={saveIdentity} disabled={savingIdentity}>
              <Save className="h-4 w-4" />
              {savingIdentity ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </div>
      </Card>

      <Card title="Preferences">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="cur">Default currency</Label>
            <Select
              id="cur"
              value={prefCurrency}
              onChange={(e) => setPrefCurrency(e.target.value as CurrencyCode)}
            >
              <option value="INR">₹ — Indian Rupee</option>
              <option value="USD">$ — US Dollar</option>
              <option value="EUR">€ — Euro</option>
              <option value="GBP">£ — British Pound</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="inc">Monthly income</Label>
            <Input
              id="inc"
              type="number"
              step="0.01"
              min="0"
              value={monthlyIncome}
              onChange={(e) => setMonthlyIncome(e.target.value)}
              placeholder="0.00"
            />
            <p className="mt-1 text-xs text-ink-soft">
              Used as a baseline for budgets and the savings rate.
            </p>
          </div>
        </div>
        <div className="mt-4">
          <Button onClick={savePreferences} disabled={savingPrefs}>
            <Save className="h-4 w-4" />
            {savingPrefs ? "Saving…" : "Save preferences"}
          </Button>
        </div>
      </Card>

      <Card title="Session">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-ink">Sign out</p>
            <p className="text-xs text-ink-soft">
              You can sign back in any time. Your data stays safe.
            </p>
          </div>
          <Button variant="outline" onClick={onSignOut}>
            <LogOut className="h-4 w-4" /> Sign out
          </Button>
        </div>
        <div className="my-4 border-t border-primary-100" />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-danger">Delete account</p>
            <p className="text-xs text-ink-soft">
              Permanently delete your profile, transactions, budgets, loans, and
              investments. This can&apos;t be undone.
            </p>
          </div>
          <Button
            variant={confirmDelete ? "danger" : "outline"}
            onClick={onDelete}
          >
            {confirmDelete ? (
              <>
                <AlertTriangle className="h-4 w-4" /> Click again to confirm
              </>
            ) : (
              <>
                <Trash2 className="h-4 w-4" /> Delete account
              </>
            )}
          </Button>
        </div>
      </Card>
    </div>
  );
}
