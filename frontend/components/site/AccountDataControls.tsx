"use client";

import { useState } from "react";
import { signOut } from "next-auth/react";
import { Button } from "@components/ui/button";

const FIELD =
  "w-full rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:text-sm dark:bg-input/30";

/** Download everything held about the account, or delete it for good (typed address, then a confirm). */
export default function AccountDataControls({ email }: { email: string }) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [fetching, setFetching] = useState(false);
  const [exportError, setExportError] = useState("");
  const matches = typed.trim().toLowerCase() === email.toLowerCase();

  // fetched rather than linked, so a refusal (signed out, too many tries) shows its reason instead of a failed download
  async function download() {
    setFetching(true);
    setExportError("");
    const r = await fetch("/api/account/export").catch(() => null);
    if (r?.ok) {
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = "sportsdataverse-account.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } else {
      const out = (await r?.json().catch(() => null)) as { message?: string } | null;
      setExportError(out?.message ?? "The download didn't start. Try again later.");
    }
    setFetching(false);
  }

  async function remove(e: React.FormEvent) {
    e.preventDefault();
    if (!matches) return;
    if (!window.confirm("Delete your account for good? Your plan is cancelled now, with no refund, and every API key stops working. This can't be undone.")) return;
    setBusy(true);
    setError("");
    const r = await fetch("/api/account/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm_email: typed }),
    }).catch(() => null);
    const out = (await r?.json().catch(() => null)) as { ok: boolean; message?: string } | null;
    if (!out?.ok) {
      setBusy(false);
      return setError(out?.message ?? "No answer came back, so the account may already be deleted. Wait a minute, then reload the page.");
    }
    setStatus("Account deleted. Signing you out.");
    // the account is gone, so every session ends at its next check anyway
    await signOut({ callbackUrl: "/" }).catch(() => setStatus("Account deleted. Close this tab; you are signed out within a minute."));
  }

  return (
    <section className="space-y-4 rounded-lg border border-border bg-card p-5">
      <h2 className="font-display text-xl font-semibold uppercase tracking-wide">Your data</h2>
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">
          A JSON file with your profile, plan, API keys (names and dates, never the keys themselves), monthly usage, feedback, plan history and invoices.
        </p>
        <Button type="button" variant="outline" onClick={download} disabled={fetching}>
          {fetching ? "Preparing…" : "Download my data"}
        </Button>
        {exportError ? (
          <p role="alert" className="text-sm text-destructive">
            {exportError}
          </p>
        ) : null}
      </div>

      <form onSubmit={remove} className="space-y-3 border-t border-border pt-4">
        <h3 className="font-semibold">Delete account</h3>
        <p className="text-sm text-muted-foreground">
          Cancels any plan at once (no refund for the rest of the period), stops every API key, and removes your email and name. Past invoices stay with
          our payment provider. You can sign up again later with the same address, as a new account.
        </p>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium">Type {email} to confirm</span>
          <input className={FIELD} type="text" autoComplete="off" autoCapitalize="none" spellCheck={false} value={typed} onChange={(e) => setTyped(e.target.value)} />
        </label>
        <Button type="submit" variant="destructive" disabled={busy || !matches}>
          {busy ? "Deleting…" : "Delete my account"}
        </Button>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <p role="status" className="text-sm text-muted-foreground">
          {status}
        </p>
      </form>
    </section>
  );
}
