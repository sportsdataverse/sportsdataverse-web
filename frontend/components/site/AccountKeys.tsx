"use client";

import { useRef, useState } from "react";
import KeyRevealCard, { type MintedKey } from "@components/platform/KeyRevealCard";
import { Button } from "@components/ui/button";
import { MAX_NOTE } from "@lib/accountKeys";
import { fmtCalls } from "@lib/tiers";

type Row = { key_id: string; note: string | null; created_at: string; calls: number };

const FIELD =
  "w-full rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:text-sm dark:bg-input/30";

async function post(path: string, body: unknown): Promise<{ ok: boolean; message?: string } & Record<string, unknown>> {
  const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  return ((await r?.json().catch(() => null)) as { ok: boolean }) ?? { ok: false };
}

/** The signed-in owner's active keys: a new one (its token shown once), or a revoke. */
export default function AccountKeys({ initial, allowed }: { initial: Row[]; allowed: number }) {
  const [rows, setRows] = useState(initial);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<"issue" | "revoke" | null>(null);
  const [minted, setMinted] = useState<MintedKey | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);

  async function issue(e: React.FormEvent) {
    e.preventDefault();
    setBusy("issue");
    setError(null);
    setStatus("");
    const out = await post("/api/account/keys", { note });
    setBusy(null);
    if (!out.ok || typeof out.token !== "string" || typeof out.key_id !== "string") {
      setError(out.message ?? "Keys can't be changed right now. Try again later.");
      return;
    }
    setMinted({ key_id: out.key_id, owner: String(out.owner ?? ""), scopes: ["read"], token: out.token, revoked: 0 });
    setRows((r) => [...r, { key_id: out.key_id as string, note: (out.note as string | null) ?? null, created_at: new Date().toISOString(), calls: 0 }]);
    setNote("");
    setStatus(`New key ${out.key_id} made. Copy its token now: it's shown once.`);
  }

  async function revoke(id: string) {
    if (!window.confirm(`Revoke ${id}? Anything using it stops working at once.`)) return;
    setBusy("revoke");
    setError(null);
    setStatus("");
    const out = await post("/api/account/keys/revoke", { key_id: id });
    setBusy(null);
    // sdv-db answers 200 for an already-revoked key; a 404 is a key it won't revoke here
    if (!out.ok) {
      setError(out.message ?? "Keys can't be changed right now. Try again later.");
      return;
    }
    setRows((r) => r.filter((k) => k.key_id !== id));
    setMinted((m) => (m?.key_id === id ? null : m));
    setStatus(`Key ${id} revoked.`);
    heading.current?.focus(); // its button is gone
  }

  return (
    <section className="space-y-4 rounded-lg border border-border bg-card p-5">
      <div>
        <h2 ref={heading} tabIndex={-1} className="font-display text-xl font-semibold uppercase tracking-wide outline-none">
          API keys
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Your plan allows {allowed} active key{allowed > 1 ? "s" : ""}. Every key draws on the same monthly calls.
        </p>
      </div>

      <p role="status" className="sr-only">
        {status}
      </p>
      {minted ? <KeyRevealCard minted={minted} lost="revoke it and make a new one" /> : null}

      {rows.length ? (
        <ul className="divide-y divide-border text-sm">
          {rows.map((k) => (
            <li key={k.key_id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div className="min-w-0">
                <p className="font-mono">{k.key_id}</p>
                <p className="text-muted-foreground">
                  {k.note ? `${k.note} · ` : ""}created {new Date(k.created_at).toLocaleDateString("en-US", { timeZone: "UTC" })} ·{" "}
                  {fmtCalls(k.calls)} calls this month
                </p>
              </div>
              <Button variant="outline" size="sm" disabled={busy !== null} aria-label={`Revoke ${k.key_id}`} onClick={() => revoke(k.key_id)}>
                Revoke
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm">No active keys.</p>
      )}

      <form onSubmit={issue} className="flex flex-wrap items-end gap-2">
        <label className="min-w-48 flex-1 space-y-1.5">
          <span className="text-sm font-medium">Label (optional)</span>
          <input className={FIELD} value={note} maxLength={MAX_NOTE} placeholder="laptop" onChange={(e) => setNote(e.target.value)} />
        </label>
        <Button type="submit" disabled={busy !== null}>
          {busy === "issue" ? "Working…" : "New key"}
        </Button>
      </form>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </section>
  );
}
