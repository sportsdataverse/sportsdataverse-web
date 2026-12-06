"use client";

import { useState } from "react";
import { signOut } from "next-auth/react";
import { Button } from "@components/ui/button";

const FIELD =
  "w-full rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:text-sm dark:bg-input/30";
const TRY_LATER = "This can't be changed right now. Try again later.";
const UNSURE = "No answer came back, so the change may have gone through. Wait a minute, then reload the page.";

/** Our route's answer, or null when none came back (the change may still have landed). */
async function post(path: string, body?: unknown): Promise<{ ok: boolean; message?: string } | null> {
  const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) }).catch(() => null);
  return (await r?.json().catch(() => null)) as { ok: boolean; message?: string } | null;
}

/** Change the password, or sign out everywhere. Both end this session too, so both sign out after. */
export default function AccountSecurity({ email, hasPassword = true }: { email: string; hasPassword?: boolean }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ on: "password" | "revoke"; message: string } | null>(null);
  const [status, setStatus] = useState("");

  async function done(on: "password" | "revoke", message: string) {
    setStatus(message);
    try {
      await signOut({ callbackUrl: "/signin" });
    } catch {
      setBusy(false);
      setError({ on, message: "Signing out failed here. This session ends when the site next checks it; then sign in again." });
    }
  }

  function failed(on: "password" | "revoke", out: { message?: string } | null) {
    setBusy(false);
    // no answer: the change may have gone through, and a retry would then say the password is wrong
    setError({ on, message: out ? (out.message ?? TRY_LATER) : UNSURE });
  }

  async function change(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const out = await post("/api/account/password", { current_password: current, new_password: next });
    if (!out?.ok) return failed("password", out);
    setCurrent("");
    setNext("");
    await done("password", "Password changed. Signing you out everywhere; sign in with the new password.");
  }

  async function revokeAll() {
    if (!window.confirm("Sign out of every browser and device, this one included? Your API keys keep working.")) return;
    setBusy(true);
    setError(null);
    const out = await post("/api/account/sessions/revoke");
    if (!out?.ok) return failed("revoke", out);
    await done("revoke", "Signed out everywhere.");
  }

  return (
    <section className="space-y-4 rounded-lg border border-border bg-card p-5">
      <h2 className="font-display text-xl font-semibold uppercase tracking-wide">Security</h2>
      <p role="status" className="sr-only">
        {status}
      </p>

      {hasPassword ? null : (
        <p className="text-sm text-muted-foreground">This account has no password: it signs in with Google or a link by email.</p>
      )}
      <form onSubmit={change} className="space-y-3" hidden={!hasPassword}>
        <p className="text-sm text-muted-foreground">Changing your password signs you out everywhere, this browser included.</p>
        {/* lets a password manager file the new password under this account */}
        <input type="email" autoComplete="username" value={email} readOnly hidden />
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
            value={next}
            onChange={(e) => setNext(e.target.value)}
          />
        </label>
        <Button type="submit" disabled={busy}>
          {busy ? "Working…" : "Change password"}
        </Button>
        {error?.on === "password" ? (
          <p role="alert" className="text-sm text-destructive">
            {error.message}
          </p>
        ) : null}
      </form>

      <div className="space-y-2 border-t border-border pt-4">
        <p className="text-sm text-muted-foreground">
          Lost a device, or signed in somewhere you shouldn&apos;t have? End every session; each device is signed out when the site next checks its session, which trouble on our side can delay. API keys are
          not affected: revoke those above.
        </p>
        <Button variant="outline" disabled={busy} onClick={revokeAll}>
          Sign out everywhere
        </Button>
        {error?.on === "revoke" ? (
          <p role="alert" className="text-sm text-destructive">
            {error.message}
          </p>
        ) : null}
      </div>
    </section>
  );
}
