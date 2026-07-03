// Erase all Supabase + app data from the current origin.
// Run this in the browser DevTools console at http://localhost:3000.
// It clears Supabase auth tokens (localStorage + cookies), and the app's
// own local data (fa.* keys), so the next visit is a clean slate.

(() => {
  // localStorage: every key for this origin
  const lsKeys = Object.keys(window.localStorage);
  const removed = { localStorage: [], cookies: [] };

  for (const k of lsKeys) {
    if (
      k.startsWith("sb-") || // Supabase auth (sb-<ref>-auth-token, etc.)
      k.startsWith("fa.")     // our app's local data (fa.tx.v1, fa.budgets.v1, ...)
    ) {
      window.localStorage.removeItem(k);
      removed.localStorage.push(k);
    }
  }

  // sessionStorage: same sweep
  for (const k of Object.keys(window.sessionStorage)) {
    if (k.startsWith("sb-") || k.startsWith("fa.")) {
      window.sessionStorage.removeItem(k);
      removed.localStorage.push("sessionStorage:" + k);
    }
  }

  // Cookies: any sb-* cookie set for this origin
  const cookies = document.cookie.split(";");
  for (const c of cookies) {
    const name = c.split("=")[0].trim();
    if (name.startsWith("sb-") || name === "supabase-auth-token") {
      // Erase for current path + root, just in case
      document.cookie = `${name}=; Path=/; Max-Age=0; SameSite=Lax`;
      document.cookie = `${name}=; Path=/; Max-Age=0; SameSite=Lax; Secure`;
      removed.cookies.push(name);
    }
  }

  console.log("Cleared:", removed);
  console.log("Reload the tab to start fresh.");
})();
