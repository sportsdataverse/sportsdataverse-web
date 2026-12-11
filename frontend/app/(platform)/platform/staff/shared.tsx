"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { TIERS } from "@lib/tiers";
import { Button } from "@components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@components/ui/dialog";
import { Input } from "@components/ui/input";

/** The sentence an error body carries: sdv-db's `detail`, or a site route's `message`. */
function said(out: unknown): string | undefined {
  const o = out as { detail?: unknown; message?: unknown } | null;
  const d = o?.detail as { msg?: unknown; message?: unknown }[] | { message?: unknown } | string | undefined;
  const text = typeof d === "string" ? d : Array.isArray(d) ? d[0]?.msg : (d?.message ?? o?.message);
  return typeof text === "string" && text ? text : undefined;
}

/** Throws on a non-2xx answer, so SWR shows the error state instead of rendering an error
 *  body. The error carries what the API said (`said`): "not configured", "busy", "no such". */
export async function fetcher(url: string) {
  const res = await fetch(url);
  if (!res.ok) {
    const out = await res.json().catch(() => null);
    throw Object.assign(new Error(`HTTP ${res.status}`), { said: said(out) });
  }
  return res.json();
}

/** Send JSON to a staff route; a refusal throws with the API's own message. */
export async function send(url: string, method: string, body: unknown) {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(said(out) ?? `HTTP ${res.status}`);
  return out;
}

export const SELECT =
  "h-9 rounded-md border border-input bg-background px-2 font-inter text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";
export const TABLE = "w-full text-left font-inter text-sm";
export const THEAD = "bg-muted text-xs uppercase text-muted-foreground";
export const CELL = "px-3 py-2";

/** A tier key with the label people see on /pricing: `team (Live)`. Unknown and internal keys stay bare. */
export const tierText = (t: string) => {
  const label = (TIERS as Record<string, { label: string } | undefined>)[t]?.label;
  return label && label.toLowerCase() !== t ? `${t} (${label})` : t;
};

export const accountHref = (owner: string) => `/platform/staff/account?owner=${encodeURIComponent(owner)}`;

/** The muted line every staff list shows while loading, on an error, or before sdv-db has the table. */
export function Note({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

/** Why a staff list did not load, in the API's own words when it gave any: a deployment
 *  without the admin key, an API with no write engine, a busy one and a missing account
 *  each say so themselves (lib/platform/keys-server.ts, sdv-db's 503 and 404 bodies). */
export function LoadError({ error, what }: { error: unknown; what: string }) {
  const why = (error as { said?: string } | null)?.said;
  return (
    <p role="alert" className="text-sm text-muted-foreground">
      Couldn&apos;t load {what}{why ? `: ${why}` : "."}
    </p>
  );
}

/** The two links under a paged staff list; a side with no handler is not shown. */
export function Pager({
  back,
  on,
  labels = ["Newer", "Older"],
}: {
  back?: () => void;
  on?: () => void;
  labels?: [string, string];
}) {
  if (!back && !on) return null;
  const link = "text-sm underline underline-offset-2";
  return (
    <div className="flex gap-3">
      {back ? (
        <button type="button" className={link} onClick={back}>
          {labels[0]}
        </button>
      ) : null}
      {on ? (
        <button type="button" className={link} onClick={on}>
          {labels[1]}
        </button>
      ) : null}
    </div>
  );
}

/** Confirm a staff change that is kept in an audit trail: a reason of 3+ characters, then `onSubmit`. */
export function ReasonDialog({
  title,
  description,
  action,
  children,
  onClose,
  onSubmit,
}: {
  title: string;
  description: string;
  action: string;
  children?: React.ReactNode;
  onClose: () => void;
  onSubmit: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (busy) return;
    setBusy(true);
    try {
      await onSubmit(reason.trim());
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => (open || busy ? null : onClose())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="break-words">{description}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm">
            Reason (kept in the audit trail)
            <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
          </label>
          {children}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={busy || reason.trim().length < 3}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : null} {action}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
