"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import useSWR from "swr";
import { toast } from "sonner";
import { StatusBadge, timeAgo } from "@components/platform/widgets";
import { Button } from "@components/ui/button";
import { TierDialog, type Account, type Change } from "../StaffClient";
import { SigninRows, type Signin } from "../signins/SigninsClient";
import { CELL, LoadError, Note, ReasonDialog, TABLE, THEAD, fetcher, send, tierText } from "../shared";

type Key = {
  key_id: string;
  scopes: string[];
  disabled: boolean;
  created_at: string;
  note: string | null;
  calls: number;
  last_used: string | null;
};
type Subscription = {
  subscription_id: string;
  status: string | null;
  hold: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean | null;
};
type Suspension = { id: number; ts: string; action: string; changed_by: string; reason: string | null };
type RequestRow = { ts: string; method: string | null; path: string | null; status: number | null; duration_ms: number | null; key_id: string | null };
type Detail = {
  period: string;
  account: Account;
  keys: Key[];
  subscriptions: Subscription[];
  tier_changes: Change[];
  suspension: { since: string; changed_by: string; reason: string | null } | null;
  suspensions: Suspension[] | null;
  signins: Signin[] | null;
  requests: RequestRow[] | null;
  errors: RequestRow[] | null;
};

const NOT_SET_UP = "Not set up on the Data API yet.";
const NO_SUSPENSIONS = "Suspending is not set up on the Data API yet (its table has not been created).";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="font-display text-lg font-semibold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

function Requests({ rows }: { rows: RequestRow[] | null }) {
  if (rows === null) return <Note>No request log on this deployment.</Note>;
  if (rows.length === 0) return <Note>None in the last 7 days.</Note>;
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className={TABLE}>
        <thead className={THEAD}>
          <tr>
            <th className={CELL}>When</th>
            <th className={CELL}>Status</th>
            <th className={CELL}>Request</th>
            <th className={CELL}>ms</th>
            <th className={CELL}>Key</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-border align-top">
              <td className={`${CELL} whitespace-nowrap text-xs text-muted-foreground`}>{timeAgo(r.ts)}</td>
              <td className={CELL}>{r.status}</td>
              <td className={`${CELL} break-all font-mono text-xs`}>
                {r.method} {r.path}
              </td>
              <td className={CELL}>{r.duration_ms === null ? "" : Math.round(r.duration_ms)}</td>
              <td className={`${CELL} font-mono text-xs`}>{r.key_id}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Staff: one account (sdv-db `GET /v1/admin/accounts/{owner}`), with suspend and the tier dialog. */
export default function AccountClient() {
  const owner = useSearchParams().get("owner") ?? "";
  const { data, error, mutate } = useSWR<Detail>(
    owner ? `/api/platform/staff/account?owner=${encodeURIComponent(owner)}` : null,
    fetcher
  );
  const [dialog, setDialog] = useState<"tier" | "suspend" | null>(null);

  if (!owner) return <Note>No account named.</Note>;
  // a failed refresh keeps the loaded page (and an open dialog with its typed reason)
  if (error && !data) return <LoadError error={error} what={owner} />;
  if (!data) return <Note>Loading…</Note>;
  const a = data.account;
  const suspended = Boolean(data.suspension);
  const facts: [string, React.ReactNode][] = [
    ["Tier", tierText(a.tier)],
    [`Used in ${data.period}`, `${a.used.toLocaleString()} / ${a.quota === null ? "∞" : a.quota.toLocaleString()}`],
    ["Rate per minute", a.rate_per_min.toLocaleString()],
    ["Created", a.created_at.slice(0, 10)],
    ["Last sign-in", timeAgo(a.last_sign_in)],
    ["Last counted request", timeAgo(a.last_request)],
    ["Stripe customer", a.stripe_customer_id ?? "none"],
    ["Stripe status", a.stripe_status ?? "none"],
    ["Billing hold", a.billing_hold ?? "none"],
  ];

  return (
    <div className="space-y-6">
      {error ? (
        // the page below is the last one that loaded: a change just made may not show yet
        <div className="flex flex-wrap items-center gap-3">
          <LoadError error={error} what="this account again (what is below may be out of date)" />
          <button type="button" className="text-sm underline underline-offset-2" onClick={() => mutate()}>
            Retry
          </button>
        </div>
      ) : null}
      <div className="space-y-2">
        <Link href="/platform/staff" className="text-xs text-muted-foreground underline-offset-2 hover:underline">
          All accounts
        </Link>
        <h1 className="break-all font-mono text-lg font-bold">{a.owner}</h1>
        {a.email ? <p className="text-sm text-muted-foreground">{a.email}</p> : null}
        {a.has_account ? null : <Note>Keys only: this owner has no account row, so it is on the default tier.</Note>}
        {data.suspension ? (
          <p className="text-sm text-destructive">
            <StatusBadge status="suspended" /> {timeAgo(data.suspension.since)} by {data.suspension.changed_by}
            {data.suspension.reason ? `: ${data.suspension.reason}` : ""}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => setDialog("tier")}>
            Change tier
          </Button>
          <Button
            size="sm"
            variant={suspended ? "outline" : "destructive"}
            onClick={() => setDialog("suspend")}
            disabled={data.suspensions === null}
            title={data.suspensions === null ? NO_SUSPENSIONS : undefined}
          >
            {suspended ? "Unsuspend" : "Suspend"}
          </Button>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {facts.map(([label, value]) => (
          <div key={label} className="rounded-lg border border-border bg-card p-3">
            <dt className="text-xs uppercase text-muted-foreground">{label}</dt>
            <dd className="mt-1 break-all font-inter text-sm">{value}</dd>
          </div>
        ))}
      </dl>

      <Section title="Keys">
        {data.keys.length === 0 ? (
          <Note>No keys.</Note>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className={TABLE}>
              <thead className={THEAD}>
                <tr>
                  <th className={CELL}>Key ID</th>
                  <th className={CELL}>Scopes</th>
                  <th className={CELL}>Calls this month</th>
                  <th className={CELL}>Last used</th>
                  <th className={CELL}>Created</th>
                </tr>
              </thead>
              <tbody>
                {data.keys.map((k) => (
                  <tr key={k.key_id} className="border-t border-border align-top">
                    <td className={`${CELL} font-mono text-xs`}>
                      {k.key_id}
                      {k.disabled ? <div className="text-muted-foreground">revoked</div> : null}
                      {k.note ? <div className="font-inter text-muted-foreground">{k.note}</div> : null}
                    </td>
                    <td className={CELL}>{k.scopes.join(", ")}</td>
                    <td className={CELL}>{k.calls.toLocaleString()}</td>
                    <td className={`${CELL} whitespace-nowrap text-xs text-muted-foreground`}>{timeAgo(k.last_used)}</td>
                    <td className={`${CELL} whitespace-nowrap text-xs text-muted-foreground`}>{k.created_at.slice(0, 10)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section title="Sign-ins">
        {data.signins === null ? <Note>{NOT_SET_UP}</Note> : <SigninRows rows={data.signins} />}
      </Section>

      <Section title="Billing">
        {data.subscriptions.length === 0 ? (
          <Note>No subscription on record.</Note>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {data.subscriptions.map((s) => (
              <li key={s.subscription_id} className="px-3 py-2 text-sm">
                <span className="font-mono text-xs">{s.subscription_id}</span> {s.status ?? "unknown"}
                {s.current_period_end ? ` · period ends ${s.current_period_end.slice(0, 10)}` : ""}
                {s.cancel_at_period_end ? " · cancels then" : ""}
                {s.hold ? <span className="text-destructive"> · held: {s.hold}</span> : null}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Tier changes and suspensions">
        {data.suspensions === null ? <Note>{NO_SUSPENSIONS}</Note> : null}
        {data.tier_changes.length === 0 && data.suspensions?.length === 0 ? <Note>None.</Note> : null}
        <ul className="divide-y divide-border rounded-lg border border-border empty:hidden">
          {(data.suspensions ?? []).map((s) => (
            <li key={`s${s.id}`} className="px-3 py-2 text-sm">
              <span className="font-medium">{s.action}</span>
              <div className="text-xs text-muted-foreground">
                {timeAgo(s.ts)} by {s.changed_by}
                {s.reason ? ` · ${s.reason}` : ""}
              </div>
            </li>
          ))}
          {data.tier_changes.map((c) => (
            <li key={c.id} className="px-3 py-2 text-sm">
              {c.old_tier ?? "new"} → <span className="font-medium">{c.new_tier}</span>
              <div className="text-xs text-muted-foreground">
                {timeAgo(c.changed_at)} by {c.changed_by}
                {c.reason ? ` · ${c.reason}` : ""}
              </div>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Recent errors">
        <Requests rows={data.errors} />
      </Section>
      <Section title="Recent requests">
        <Requests rows={data.requests} />
      </Section>

      {dialog === "tier" ? (
        <TierDialog
          account={a}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null);
            void mutate();
          }}
        />
      ) : null}
      {dialog === "suspend" ? (
        <ReasonDialog
          title={suspended ? "Unsuspend account" : "Suspend account"}
          description={
            suspended
              ? `${a.owner} can use its keys and the website again.`
              : `${a.owner} is refused on its calls, by key and through the website, within 30 seconds and until it is unsuspended (it can still open the billing portal). Keys are kept. Billing is not touched: cancel or refund in Stripe.`
          }
          action={suspended ? "Unsuspend" : "Suspend"}
          onClose={() => setDialog(null)}
          onSubmit={async (reason) => {
            try {
              await send("/api/platform/staff/suspend", "POST", { owner: a.owner, suspend: !suspended, reason });
              toast.success(`${a.owner} ${suspended ? "restored" : "suspended"}`);
              setDialog(null);
              void mutate();
            } catch (err) {
              toast.error(suspended ? "Unsuspend failed" : "Suspend failed", {
                description: err instanceof Error ? err.message : String(err),
              });
            }
          }}
        />
      ) : null}
    </div>
  );
}
