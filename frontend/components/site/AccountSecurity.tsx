"use client";

import { useState } from "react";
import { signOut } from "next-auth/react";
import { Button } from "@components/ui/button";

const FIELD =
  "w-full rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:text-sm dark:bg-input/30";
const TRY_LATER = "This can't be changed right now. Try again later.";

async function post(path: string, body?: unknown): Promise<{ ok: boolean; message?: string }> {
  const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) }).catch(() => null);
  return ((await r?.json().catch(() => null)) as { ok: boolean; message?: string }) ?? { ok: false };
}

/** Change the password, or sign out everywhere. Both end this session too, so both sign out after. */
export default function AccountSecurity() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");

  async function done(message: string) {
    setStatus(message);
    await signOut({ callbackUrl: "/signin" });
  }

  async function change(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const out = await post("/api/account/password", { current_password: current, new_password: next });
    if (!out.ok) {
      setBusy(false);
      setError(out.message ?? TRY_LATER);
      return;
    }
    setCurrent("");
    setNext("");
    await done("Password changed. Signing you out everywhere; sign in with the new password.");
  }

  async function revokeAll() {
    if (!window.confirm("Sign out of every browser and device, this one included? Your API keys keep working.")) return;
    setBusy(true);
    setError(null);
    const out = await post("/api/account/sessions/revoke");
    if (!out.ok) {
      setBusy(false);
      setError(out.message ?? TRY_LATER);
      return;
    }
    await done("Signed out everywhere.");
  }

  return (
    <section className="space-y-4 rounded-lg border border-border bg-card p-5">
      <h2 className="font-display text-xl font-semibold uppercase tracking-wide">Security</h2>
      <p role="status" className="sr-only">
        {status}
      </p>

      <form onSubmit={change} className="space-y-3">
        <p className="text-sm text-muted-foreground">Changing your password signs you out everywhere, this browser included.</p>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium">Current password</span>
          <input className={FIELD} type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium">New password (12 characters or more)</span>
          <input
            className={FIELD}
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
            maxLength={256}
            value={next}
            onChange={(e) => setNext(e.target.value)}
          />
        </label>
        <Button type="submit" disabled={busy}>
          {busy ? "Working…" : "Change password"}
        </Button>
      </form>

      <div className="space-y-2 border-t border-border pt-4">
        <p className="text-sm text-muted-foreground">Lost a device, or signed in somewhere you shouldn&apos;t have? End every session. API keys are not affected: revoke those above.</p>
        <Button variant="outline" disabled={busy} onClick={revokeAll}>
          Sign out everywhere
        </Button>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </section>
  );
}
