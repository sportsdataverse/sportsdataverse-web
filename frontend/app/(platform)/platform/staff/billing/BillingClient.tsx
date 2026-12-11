"use client";

import { useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { toast } from "sonner";
import { timeAgo } from "@components/platform/widgets";
import { Button } from "@components/ui/button";
import { CELL, LoadError, Note, ReasonDialog, TABLE, THEAD, accountHref, fetcher, send, tierText } from "../shared";

type Hold = {
  subscription_id: string;
  owner: string;
  status: string | null;
  hold: string;
  hold_ref: string | null;
  hold_at: string | null;
  hold_tier: string | null;
};
type Unlinked = {
  event_id: string;
  customer: string | null;
  subscription_id: string | null;
  type: string;
  first_seen: string;
  attempts: number;
  alerting: boolean;
};

/** Staff: billing follow-ups (sdv-db `/v1/admin/billing/holds` and `/unlinked`): release a
 *  refund or dispute hold, and see who paid without an account to attach it to. */
export default function BillingClient() {
  const holds = useSWR<{ holds: Hold[] }>("/api/platform/staff/billing?view=holds", fetcher);
  const unlinked = useSWR<{ events: Unlinked[] }>("/api/platform/staff/billing?view=unlinked", fetcher);
  const [releasing, setReleasing] = useState<Hold | null>(null);
  const [force, setForce] = useState(false);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Billing</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Subscriptions held by a refund or a dispute, and payments that reached no account.
          Nothing here charges, refunds or cancels: do that in Stripe.
        </p>
      </div>

      <section className="space-y-2">
        <h2 className="font-display text-lg font-semibold tracking-tight">Holds</h2>
        {holds.error ? (
          <LoadError error={holds.error} what="the holds list" />
        ) : !holds.data ? (
          <Note>Loading…</Note>
        ) : holds.data.holds.length === 0 ? (
          <Note>No subscription is held.</Note>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className={TABLE}>
              <thead className={THEAD}>
                <tr>
                  <th className={CELL}>Owner</th>
                  <th className={CELL}>Hold</th>
                  <th className={CELL}>Was on</th>
                  <th className={CELL}>Held</th>
                  <th className={CELL}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {holds.data.holds.map((h) => (
                  <tr key={h.subscription_id} className="border-t border-border align-top">
                    <td className={`${CELL} min-w-48`}>
                      <Link href={accountHref(h.owner)} className="break-all font-mono text-xs underline-offset-2 hover:underline">
                        {h.owner}
                      </Link>
                      <div className="break-all font-mono text-xs text-muted-foreground">{h.subscription_id}</div>
                    </td>
                    <td className={CELL}>
                      {h.hold}
                      <div className="text-xs text-muted-foreground">Stripe: {h.status ?? "unknown"}</div>
                      {h.hold_ref ? <div className="break-all font-mono text-xs text-muted-foreground">{h.hold_ref}</div> : null}
                    </td>
                    <td className={CELL}>{h.hold_tier ? tierText(h.hold_tier) : ""}</td>
                    <td className={`${CELL} whitespace-nowrap text-xs text-muted-foreground`}>{h.hold_at ? timeAgo(h.hold_at) : ""}</td>
                    <td className={`${CELL} text-right`}>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setForce(false);
                          setReleasing(h);
                        }}
                      >
                        Release
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-lg font-semibold tracking-tight">Payments with no account</h2>
        {unlinked.error ? (
          <LoadError error={unlinked.error} what="the unlinked payments list" />
        ) : !unlinked.data ? (
          <Note>Loading…</Note>
        ) : unlinked.data.events.length === 0 ? (
          <Note>Every paid subscription event found its account.</Note>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className={TABLE}>
              <thead className={THEAD}>
                <tr>
                  <th className={CELL}>Stripe customer</th>
                  <th className={CELL}>Event</th>
                  <th className={CELL}>First seen</th>
                  <th className={CELL}>Tries</th>
                </tr>
              </thead>
              <tbody>
                {unlinked.data.events.map((u) => (
                  <tr key={u.event_id} className="border-t border-border align-top">
                    <td className={`${CELL} break-all font-mono text-xs`}>
                      {u.customer}
                      <div className="text-muted-foreground">{u.subscription_id}</div>
                    </td>
                    <td className={CELL}>
                      {u.type}
                      <div className="break-all font-mono text-xs text-muted-foreground">{u.event_id}</div>
                    </td>
                    <td className={`${CELL} whitespace-nowrap text-xs`}>
                      {timeAgo(u.first_seen)}
                      {u.alerting ? <div className="text-destructive">paying without access</div> : null}
                    </td>
                    <td className={CELL}>{u.attempts}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {releasing ? (
        <ReasonDialog
          title="Release hold"
          description={`${releasing.owner}: clear the ${releasing.hold} hold. The tier comes back only if the subscription still pays and is the account's plan.`}
          action="Release"
          onClose={() => setReleasing(null)}
          onSubmit={async (reason) => {
            try {
              const out = await send("/api/platform/staff/billing", "POST", {
                subscription_id: releasing.subscription_id,
                reason,
                force,
              });
              toast.success(`Hold released: ${releasing.owner} is on ${tierText(out.tier)}`, { description: out.detail });
              setReleasing(null);
              void holds.mutate();
            } catch (err) {
              toast.error("Release failed", { description: err instanceof Error ? err.message : String(err) });
            }
          }}
        >
          {releasing.hold.startsWith("dispute") ? (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4" checked={force} onChange={(e) => setForce(e.target.checked)} />
              Release even if a dispute on it is still open
            </label>
          ) : null}
        </ReasonDialog>
      ) : null}
    </div>
  );
}
