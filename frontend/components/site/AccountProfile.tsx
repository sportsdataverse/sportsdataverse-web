"use client";

import { useState } from "react";
import { Button } from "@components/ui/button";

const FIELD =
  "w-full rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:text-sm dark:bg-input/30";

/** The account's address and display name; the name can be set or cleared. */
export default function AccountProfile({ email, displayName }: { email: string; displayName: string | null }) {
  const [name, setName] = useState(displayName ?? "");
  const [saved, setSaved] = useState(displayName ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setStatus("");
    const r = await fetch("/api/account/profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ display_name: name }),
    }).catch(() => null);
    const out = (await r?.json().catch(() => null)) as { ok: boolean; message?: string; display_name?: string | null } | null;
    setBusy(false);
    if (!out?.ok) return setError(out?.message ?? "No answer came back. Reload the page to see whether the name changed.");
    setName(out.display_name ?? "");
    setSaved(out.display_name ?? "");
    setStatus(out.display_name ? "Name saved." : "Name cleared.");
  }

  return (
    <section className="space-y-4 rounded-lg border border-border bg-card p-5">
      <h2 className="font-display text-xl font-semibold uppercase tracking-wide">Profile</h2>
      <p className="text-sm">
        Email: <strong className="break-all">{email}</strong>
      </p>
      <p className="text-sm text-muted-foreground">Your email is your account&apos;s key, so it can&apos;t be changed here. To use another address, sign up with it.</p>
      <form onSubmit={save} className="space-y-3">
        <label className="block space-y-1.5">
          <span className="text-sm font-medium">Display name (optional, up to 64 characters)</span>
          <input className={FIELD} autoComplete="name" maxLength={64} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <Button type="submit" disabled={busy || name.trim() === saved}>
          {busy ? "Saving…" : "Save name"}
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
