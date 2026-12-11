"use client";

import { useEffect, useState } from "react";
import useSWR from "swr";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { STAFF_TIERS, parseOverride } from "@lib/staff";
import { TIERS } from "@lib/tiers";
import { timeAgo } from "@components/platform/widgets";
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

type Account = {
  owner: string;
  tier: string;
  email: string | null;
  used: number;
  quota: number | null;
  rate_per_min: number;
  quota_override: number | null;
  rate_override: number | null;
  active_keys: number;
  updated_at: string;
  updated_by: string | null;
  stripe_subscription_id: string | null;
};

/** sdv-db's STRIPE_TIERS (usage.py): a move to any other tier unlinks the subscription. */
const STRIPE_TIERS = new Set(["free", "academic", "plus", "pro", "team"]);

/** A tier key with the label people see on /pricing: `team (Live)`. Unknown and internal keys stay bare. */
const tierText = (t: string) => {
  const label = (TIERS as Record<string, { label: string } | undefined>)[t]?.label;
  return label && label.toLowerCase() !== t ? `${t} (${label})` : t;
};

type Change = {
  id: number;
  owner: string;
  old_tier: string | null;
  new_tier: string;
  changed_by: string;
  reason: string | null;
  changed_at: string;
};

/** Throws on a non-2xx answer, so SWR shows the error state instead of rendering an error body. */
async function fetcher(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

const SELECT =
  "h-9 rounded-md border border-input bg-background px-2 font-inter text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

/** Staff: Data API accounts and tier changes (ACC-2026-0162). Every call goes through
 *  /api/platform/staff/*, which holds the admin key and stamps the signed-in login. */
export default function StaffClient() {
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [tier, setTier] = useState("");
  const [historyOwner, setHistoryOwner] = useState<string | null>(null);
  const [editing, setEditing] = useState<Account | null>(null);

  // One request per pause in typing, not per keystroke: each goes out with the admin key.
  useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  const params = new URLSearchParams({ limit: "200" });
  if (search) params.set("q", search);
  if (tier) params.set("tier", tier);
  const accounts = useSWR<{ period: string; total: number; accounts: Account[] }>(
    `/api/platform/staff/accounts?${params}`,
    fetcher,
    { keepPreviousData: true }
  );
  const history = useSWR<{ changes: Change[] }>(
    `/api/platform/staff/tier-changes?limit=50${historyOwner ? `&owner=${encodeURIComponent(historyOwner)}` : ""}`,
    fetcher
  );
  const rows = accounts.data?.accounts ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Accounts</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Data API accounts, this month&apos;s usage, and tier changes. A change is recorded
          under your GitHub login.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search owner or email"
          aria-label="Search owner or email"
          className="max-w-xs"
          autoComplete="off"
          spellCheck={false}
        />
        <select
          value={tier}
          onChange={(e) => setTier(e.target.value)}
          aria-label="Filter by tier"
          className={SELECT}
        >
          <option value="">All tiers</option>
          {STAFF_TIERS.map((t) => (
            <option key={t} value={t}>
              {tierText(t)}
            </option>
          ))}
        </select>
        {accounts.data ? (
          <p className="self-center text-xs text-muted-foreground">
            {accounts.data.total.toLocaleString()} accounts · {accounts.data.period}
            {accounts.data.total > rows.length ? " · first " + rows.length + " shown, search to narrow" : ""}
          </p>
        ) : null}
      </div>

      {accounts.error ? (
        <p className="text-sm text-muted-foreground">Couldn&apos;t load accounts.</p>
      ) : !accounts.data ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-left font-inter text-sm">
            <thead className="bg-muted text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Owner</th>
                <th className="px-3 py-2">Tier</th>
                <th className="px-3 py-2">Used / quota</th>
                <th className="px-3 py-2">Keys</th>
                <th className="px-3 py-2">Updated</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.owner} className="border-t border-border align-top">
                  <td className="min-w-48 px-3 py-2">
                    <div className="break-all font-mono text-xs">{a.owner}</div>
                    {a.email ? <div className="text-xs text-muted-foreground">{a.email}</div> : null}
                  </td>
                  <td className="px-3 py-2">
                    {tierText(a.tier)}
                    {a.quota_override !== null || a.rate_override !== null ? (
                      <div className="text-xs text-muted-foreground">contract overrides</div>
                    ) : null}
                    {a.stripe_subscription_id ? (
                      <div className="text-xs text-muted-foreground">billed through Stripe</div>
                    ) : null}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2">
                    {a.used.toLocaleString()} / {a.quota === null ? "∞" : a.quota.toLocaleString()}
                  </td>
                  <td className="px-3 py-2">{a.active_keys}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">
                    {timeAgo(a.updated_at)}
                    {a.updated_by ? <div>by {a.updated_by}</div> : null}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    <Button size="sm" variant="outline" onClick={() => setEditing(a)}>
                      Change tier
                    </Button>{" "}
                    <Button size="sm" variant="ghost" onClick={() => setHistoryOwner(a.owner)}>
                      History
                    </Button>
                  </td>
                </tr>
              ))}
              {rows.length === 0 ? (
                <tr>
                  <td className="px-3 py-2 text-muted-foreground" colSpan={6}>
                    No accounts match.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      )}

      <section className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-display text-lg font-semibold tracking-tight">
            Tier changes{historyOwner ? ` · ${historyOwner}` : ""}
          </h2>
          {historyOwner ? (
            <Button size="sm" variant="ghost" onClick={() => setHistoryOwner(null)}>
              Show all
            </Button>
          ) : null}
        </div>
        {history.error ? (
          <p className="text-sm text-muted-foreground">Couldn&apos;t load the history.</p>
        ) : !history.data ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : history.data.changes.length === 0 ? (
          <p className="text-sm text-muted-foreground">No changes yet.</p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {history.data.changes.map((c) => (
              <li key={c.id} className="px-3 py-2 text-sm">
                <span className="break-all font-mono text-xs">{c.owner}</span>{" "}
                {c.old_tier ?? "new"} → <span className="font-medium">{c.new_tier}</span>
                <div className="text-xs text-muted-foreground">
                  {timeAgo(c.changed_at)} by {c.changed_by}
                  {c.reason ? ` · ${c.reason}` : ""}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {editing ? (
        <TierDialog
          account={editing}
          onClose={() => setEditing(null)}
          onDone={() => {
            setEditing(null);
            void accounts.mutate();
            void history.mutate();
          }}
        />
      ) : null}
    </div>
  );
}

function TierDialog({
  account,
  onClose,
  onDone,
}: {
  account: Account;
  onClose: () => void;
  onDone: () => void;
}) {
  const [tier, setTier] = useState(account.tier);
  const [quota, setQuota] = useState(account.quota_override?.toString() ?? "");
  const [rate, setRate] = useState(account.rate_override?.toString() ?? "");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const quotaN = parseOverride(quota, 0);
  const rateN = parseOverride(rate, 1);
  const badNumber = quotaN === undefined || rateN === undefined;
  const billed = Boolean(account.stripe_subscription_id);

  async function save() {
    if (busy || badNumber) return;
    setBusy(true);
    try {
      const res = await fetch("/api/platform/staff/tier", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          owner: account.owner,
          tier,
          reason,
          quota_per_month: quotaN,
          rate_per_min: rateN,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        const d = body?.detail;
        const detail = typeof d === "string" ? d : Array.isArray(d) ? d[0]?.msg : d?.message;
        throw new Error(detail ?? body?.message ?? `HTTP ${res.status}`);
      }
      toast.success(`${account.owner} is now on ${tierText(tier)}`);
      onDone();
    } catch (err) {
      toast.error("Tier change failed", {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => (open || busy ? null : onClose())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change tier</DialogTitle>
          <DialogDescription className="break-all">
            {account.owner} is on {tierText(account.tier)}. Every key of the owner follows. Leave an
            override empty to clear it.
          </DialogDescription>
          {billed && !STRIPE_TIERS.has(tier) ? (
            <p className="text-sm text-destructive">
              This account pays through Stripe. Moving it to {tierText(tier)} unlinks the subscription
              but does not cancel it: cancel it in the Stripe dashboard too.
            </p>
          ) : billed && tier !== account.tier ? (
            <p className="text-sm text-muted-foreground">
              This account pays through Stripe: a later subscription event can set the tier back
              to the plan it pays for.
            </p>
          ) : null}
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm">
            Tier
            <select value={tier} onChange={(e) => setTier(e.target.value)} className={SELECT}>
              {STAFF_TIERS.map((t) => (
                <option key={t} value={t}>
                  {tierText(t)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Monthly quota override
            <Input inputMode="numeric" value={quota} onChange={(e) => setQuota(e.target.value)} placeholder="tier default" aria-invalid={quotaN === undefined} />
            {quotaN === undefined ? <span className="text-xs text-destructive">A whole number, no commas or spaces.</span> : null}
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Rate per minute override
            <Input inputMode="numeric" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="tier default" aria-invalid={rateN === undefined} />
            {rateN === undefined ? <span className="text-xs text-destructive">A whole number above 0.</span> : null}
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Reason (kept in the audit trail)
            <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="e.g. contract signed 2026-12-07" />
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={save} disabled={busy || badNumber || reason.trim().length < 3}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : null} Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
