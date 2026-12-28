"use client";

import { useRef, useState } from "react";
import KeyRevealCard, { type MintedKey } from "@components/platform/KeyRevealCard";
import { Toaster } from "@components/ui/sonner";
import { Button } from "@components/ui/button";
import { KEY_ENVIRONMENTS, MAX_NOTE, type KeyEnvironment } from "@lib/accountKeys";
import type { KeyBudget } from "@lib/keyBudget";
import { fmtCalls } from "@lib/tiers";

/** `managed`: false for a write/admin key, which only an admin can rotate or revoke */
type Row = { key_id: string; note: string | null; created_at: string; last_used: string | null; calls: number; managed?: boolean; environment?: KeyEnvironment | null };

const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { timeZone: "UTC" });

const FIELD =
  "w-full rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:text-sm dark:bg-input/30";

async function mutate(path: string, body: unknown, method: "POST" | "PATCH" | "PUT" = "POST"): Promise<{ ok: boolean; message?: string } & Record<string, unknown>> {
  const r = await fetch(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  return ((await r?.json().catch(() => null)) as { ok: boolean }) ?? { ok: false };
}

/** The signed-in owner's active keys: a new one (its token shown once), a new token for one, or a revoke. */
/** The note for an account holding more keys than its plan allows (keys from before the one-key limit). */
function overLimit(rows: Row[], allowed: number): string {
  if (rows.length <= allowed) return "";
  const need = rows.length - allowed + 1;
  const here = rows.filter((k) => k.managed !== false).length; // write/admin keys only an admin can revoke
  const kept = " The keys you held before the limit keep working; get a new token to replace one";
  return need <= here
    ? `${kept}, or revoke ${need} to make room for a new key.`
    : `${kept}. Some of them only SportsDataverse can revoke: write to us to make room for a new key.`;
}

export default function AccountKeys({ initial, allowed, environments = false, initialBudget }: { initial: Row[]; allowed: number; environments?: boolean; initialBudget?: KeyBudget | null }) {
  const [rows, setRows] = useState(initial);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<"issue" | "revoke" | "rotate" | "environment" | "budget" | null>(null);
  const [minted, setMinted] = useState<MintedKey | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);

  const [budget, setBudget] = useState(initialBudget);
  const managed = rows.find(k => k.managed !== false);
  async function saveBudget(ceiling: number | null) {
    if (!managed || !budget || busy) return;
    setBusy("budget");
    setError(null);
    setStatus("");
    const out = await mutate("/api/account/keys", { key_id: managed.key_id, ceiling }, "PUT");
    setBusy(null);
    const next = out.budget as KeyBudget | undefined;
    if (!out.ok || !next || next.ceiling !== ceiling) {
      setError(out.message ?? "Refresh your account to check the current budget.");
      return;
    }
    setBudget(next);
    setStatus(ceiling === null ? "Key ceiling removed." : "Key ceiling changed to " + fmtCalls(ceiling) + " calls.");
  }

  async function designate(e: React.FormEvent<HTMLFormElement>, id: string) {
    e.preventDefault();
    const choice = new FormData(e.currentTarget).get("environment");
    const environment = KEY_ENVIRONMENTS.find((value) => value === choice);
    if (!environment) return;
    setBusy("environment");
    setError(null);
    setStatus("");
    const out = await mutate("/api/account/keys", { key_id: id, environment }, "PATCH");
    setBusy(null);
    if (!out.ok || out.environment !== environment) {
      setError(out.message ?? "Could not confirm the environment. Refresh your account.");
      return;
    }
    setRows((r) => r.map((k) => k.key_id === id ? { ...k, environment } : k));
    setStatus(`Environment for ${id} changed to ${environment}.`);
  }

  async function issue(e: React.FormEvent) {
    e.preventDefault();
    setBusy("issue");
    setError(null);
    setStatus("");
    const out = await mutate("/api/account/keys", { note });
    setBusy(null);
    if (!out.ok || typeof out.token !== "string" || typeof out.key_id !== "string") {
      setError(out.message ?? "Keys can't be changed right now. Try again later.");
      return;
    }
    setMinted({ key_id: out.key_id, owner: String(out.owner ?? ""), scopes: ["read"], token: out.token, revoked: 0 });
    setRows((r) => [...r, { key_id: out.key_id as string, note: (out.note as string | null) ?? null, created_at: new Date().toISOString(), last_used: null, calls: 0 }]);
    setNote("");
    setStatus(`New key ${out.key_id} made. Copy its token now: it's shown once.`);
  }

  async function rotate(id: string) {
    const hides = minted && minted.key_id !== id ? " The new token shown above will be hidden: copy it first." : "";
    if (!window.confirm(`New token for ${id}? The old token stops working at once; the label and limits stay.${hides}`)) return;
    setBusy("rotate");
    setError(null);
    setStatus("");
    const out = await mutate("/api/account/keys/rotate", { key_id: id });
    setBusy(null);
    if (!out.ok || typeof out.token !== "string" || typeof out.key_id !== "string") {
      if (out.gone === true) {
        setRows((r) => r.filter((k) => k.key_id !== id));
        setMinted((m) => (m?.key_id === id ? null : m));
      }
      setError(out.message ?? "Keys can't be changed right now. Try again later.");
      return;
    }
    const scopes = Array.isArray(out.scopes) ? (out.scopes as string[]) : ["read"];
    setMinted({ key_id: out.key_id, owner: String(out.owner ?? ""), scopes, token: out.token, revoked: 1 });
    const fresh = { key_id: out.key_id as string, note: (out.note as string | null) ?? null, created_at: new Date().toISOString(), last_used: null, calls: 0 };
    setRows((r) => r.map((k) => (k.key_id === id ? fresh : k)));
    setStatus(`Key ${id} replaced by ${out.key_id}. Copy its token now: it's shown once.`);
    heading.current?.focus(); // its button is gone; the token card is just below
  }

  async function revoke(id: string) {
    if (!window.confirm(`Revoke ${id}? Anything using it stops working at once.`)) return;
    setBusy("revoke");
    setError(null);
    setStatus("");
    const out = await mutate("/api/account/keys/revoke", { key_id: id });
    setBusy(null);
    // sdv-db answers 200 for an already-revoked key; a 404 is a key it won't revoke here
    if (!out.ok) {
      if (out.gone === true) {
        setRows((r) => r.filter((k) => k.key_id !== id));
        setMinted((m) => (m?.key_id === id ? null : m));
      }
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
          {overLimit(rows, allowed)}
          {environments && " Set an environment on an existing key. Clients that send X-SDV-Environment must match it. Clients that omit the header are unaffected. Set the environment again after replacing a token."}
        </p>
      </div>

      <p role="status" className="sr-only">
        {status}
      </p>
      {/* KeyRevealCard also runs outside the platform layout here. */}
      <Toaster richColors position="top-right" />
      {minted ? <KeyRevealCard minted={minted} lost="get a new token for it" /> : null}

      {budget && managed && (
        <form key={String(budget.ceiling) + "/" + managed.key_id} className="space-y-3 rounded-md border p-3 text-sm"
          onSubmit={e => {
            e.preventDefault();
            const value = new FormData(e.currentTarget).get("ceiling");
            if (typeof value === "string" && value.length) void saveBudget(Number(value));
          }}>
          <h3 className="font-semibold">Monthly API key budget</h3>
          <p className="tabular-nums">Keys used {fmtCalls(budget.used)} calls · {fmtCalls(budget.remaining)} left for keys · {fmtCalls(budget.account_remaining)} left on the account</p>
          <p className="text-muted-foreground">All keys share this ceiling, including replacements. Website queries use only the account balance. Zero stops key spending. Clear the ceiling before downgrading if you want to remove it.</p>
          <div className="flex flex-wrap items-end gap-2">
            <label className="grid min-w-0 gap-1">
              <span>Monthly ceiling · {budget.ceiling === null ? "None" : fmtCalls(budget.ceiling)}</span>
              <input name="ceiling" type="number" min="0" max={Math.min(budget.quota, 2147483647)} step="1" required
                defaultValue={budget.ceiling ?? ""} disabled={busy !== null} className={FIELD} />
            </label>
            <Button type="submit" disabled={busy !== null} size="sm">Save ceiling</Button>
            <Button type="button" onClick={() => saveBudget(null)} disabled={busy !== null || budget.ceiling === null} variant="outline" size="sm">Remove ceiling</Button>
          </div>
        </form>
      )}

      {rows.length ? (
        <ul className="divide-y divide-border text-sm">
          {rows.map((k) => (
            <li key={k.key_id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div className="min-w-0">
                <p className="font-mono">{k.key_id}</p>
                <p className="text-muted-foreground">
                  {k.note ? `${k.note} · ` : ""}created {day(k.created_at)} · {fmtCalls(k.calls)} calls this month
                  {k.last_used ? ` · last used ${day(k.last_used)}` : ""}
                </p>
              </div>
              {environments && k.managed !== false && (
                <form onSubmit={(e) => designate(e, k.key_id)} className="flex flex-wrap items-end gap-2">
                  <label className="grid gap-1">
                    <span>Environment · {k.environment ?? "Unassigned"}</span>
                    <select name="environment" aria-label={`Environment for ${k.key_id}`} required
                      className="rounded-md border bg-card p-1.5" defaultValue={k.environment ?? ""} disabled={busy !== null}>
                      <option disabled value="">Choose environment</option>
                      {KEY_ENVIRONMENTS.map((v) => <option key={v}>{v}</option>)}
                    </select>
                  </label>
                  <Button type="submit" variant="outline" size="sm" disabled={busy !== null}>Save environment</Button>
                </form>
              )}
              {k.managed === false ? (
                <p className="text-xs text-muted-foreground">Managed by SportsDataverse</p>
              ) : (
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={busy !== null} aria-label={`New token for ${k.key_id}`} onClick={() => rotate(k.key_id)}>
                    New token
                  </Button>
                  <Button variant="outline" size="sm" disabled={busy !== null} aria-label={`Revoke ${k.key_id}`} onClick={() => revoke(k.key_id)}>
                    Revoke
                  </Button>
                </div>
              )}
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
