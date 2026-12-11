"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { STAFF_TIERS, parseOverride } from "@lib/staff";
import { StatusBadge, timeAgo } from "@components/platform/widgets";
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
import { CELL, LoadError, Note, Pager, SELECT, TABLE, THEAD, accountHref, fetcher, send, tierText } from "./shared";

export type Account = {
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
  stripe_customer_id: string | null;
  stripe_status: string | null;
  billing_hold: string | null;
  created_at: string;
  last_request: string | null;
  last_sign_in: string | null;
  suspended: boolean;
  has_account: boolean;
};

/** sdv-db's STRIPE_TIERS (usage.py): a move to any other tier unlinks the subscription. */
const STRIPE_TIERS = new Set(["free", "academic", "plus", "pro", "team"]);

export type Change = {
  id: number;
  owner: string;
  old_tier: string | null;
  new_tier: string;
  changed_by: string;
  reason: string | null;
  changed_at: string;
};

const PAGE = 200;

/** Staff: Data API accounts and tier changes (ACC-2026-0162). Every call goes through
 *  /api/platform/staff/*, which holds the admin key and stamps the signed-in login. */
export default function StaffClient() {
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [tier, setTier] = useState("");
  const [offset, setOffset] = useState(0);
  const [historyOwner, setHistoryOwner] = useState<string | null>(null);
  const [editing, setEditing] = useState<Account | null>(null);

  // One request per pause in typing, not per keystroke: each goes out with the admin key.
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(q.trim());
      setOffset(0);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const params = new URLSearchParams({ limit: String(PAGE), offset: String(offset) });
  if (search) params.set("q", search);
  if (tier) params.set("tier", tier);
  const accounts = useSWR<{ period: string; total: number; accounts: Account[]; not_set_up?: string[] }>(
    `/api/platform/staff/accounts?${params}`,
    fetcher,
    { keepPreviousData: true }
  );
  const history = useSWR<{ changes: Change[] }>(
    `/api/platform/staff/tier-changes?limit=50${historyOwner ? `&owner=${encodeURIComponent(historyOwner)}` : ""}`,
    fetcher
  );
  const rows = accounts.data?.accounts ?? [];
  // while a page, search or tier loads, or after it failed, the rows kept are the ones before it:
  // no range, no turning
  const settled = !accounts.isLoading && !accounts.error;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Accounts</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Data API accounts, this month&apos;s usage, and tier changes. A change is recorded
          under your GitHub login. An owner&apos;s name opens its page.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search owner, email or key ID"
          aria-label="Search owner, email or key ID"
          className="max-w-xs"
          autoComplete="off"
          spellCheck={false}
        />
        <select
          value={tier}
          onChange={(e) => {
            setTier(e.target.value);
            setOffset(0);
          }}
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
            {settled && rows.length && accounts.data.total > rows.length
              ? ` · ${offset + 1} to ${offset + rows.length}`
              : ""}
          </p>
        ) : null}
      </div>

      {accounts.data?.not_set_up?.length ? (
        <Note>
          Sign-ins and suspensions are not set up on the Data API yet (missing:{" "}
          {accounts.data.not_set_up.join(", ")}), so those columns are empty.
        </Note>
      ) : null}

      <Pager
        labels={["Previous", "Next"]}
        back={settled && offset ? () => setOffset(Math.max(0, offset - PAGE)) : undefined}
        on={
          settled && accounts.data && accounts.data.total > offset + rows.length
            ? () => setOffset(offset + PAGE)
            : undefined
        }
      />

      {accounts.error ? (
        <LoadError error={accounts.error} what="the account list" />
      ) : !accounts.data ? (
        <Note>Loading…</Note>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className={TABLE}>
            <thead className={THEAD}>
              <tr>
                <th className={CELL}>Owner</th>
                <th className={CELL}>Tier</th>
                <th className={CELL}>Used / quota</th>
                <th className={CELL}>Keys</th>
                <th className={CELL}>Created</th>
                <th className={CELL}>Last sign-in</th>
                <th className={CELL}>Last request</th>
                <th className={CELL}>Updated</th>
                <th className={CELL}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.owner} className="border-t border-border align-top">
                  <td className="min-w-48 px-3 py-2">
                    <Link href={accountHref(a.owner)} className="break-all font-mono text-xs underline-offset-2 hover:underline">
                      {a.owner}
                    </Link>
                    {a.email ? <div className="text-xs text-muted-foreground">{a.email}</div> : null}
                    {a.suspended ? <StatusBadge status="suspended" /> : null}
                    {a.has_account ? null : (
                      <div className="text-xs text-muted-foreground">keys only, no account row</div>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    {tierText(a.tier)}
                    {a.quota_override !== null || a.rate_override !== null ? (
                      <div className="text-xs text-muted-foreground">contract overrides</div>
                    ) : null}
                    {a.stripe_subscription_id ? (
                      <div className="text-xs text-muted-foreground">
                        billed through Stripe{a.stripe_status ? `: ${a.stripe_status}` : ""}
                      </div>
                    ) : null}
                    {a.billing_hold ? (
                      <div className="text-xs text-destructive">held: {a.billing_hold}</div>
                    ) : null}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2">
                    {a.used.toLocaleString()} / {a.quota === null ? "∞" : a.quota.toLocaleString()}
                  </td>
                  <td className="px-3 py-2">{a.active_keys}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">{a.created_at.slice(0, 10)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">{timeAgo(a.last_sign_in)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">{timeAgo(a.last_request)}</td>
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
                  <td className="px-3 py-2 text-muted-foreground" colSpan={9}>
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
          <LoadError error={history.error} what="the history" />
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

export function TierDialog({
  account,
  onClose,
  onDone,
}: {
  account: Pick<Account, "owner" | "tier" | "quota_override" | "rate_override" | "stripe_subscription_id">;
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
      await send("/api/platform/staff/tier", "PUT", {
        owner: account.owner,
        tier,
        reason,
        quota_per_month: quotaN,
        rate_per_min: rateN,
      });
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
