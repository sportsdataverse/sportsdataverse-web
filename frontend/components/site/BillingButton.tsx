"use client";

import { useEffect, useState } from "react";
import { Button } from "@components/ui/button";
import { billingNext } from "@lib/billing";
import type { TierName } from "@lib/tiers";

/**
 * Checkout for `tier`, or the billing portal without one (on its plan picker
 * with `flow="plan"`): asks /api/billing/* for a Stripe URL and goes there
 * (lib/billing.ts `billingNext` says where else).
 */
export default function BillingButton({
  tier,
  flow,
  from,
  children,
  className,
  variant,
}: {
  tier?: TierName;
  flow?: "plan";
  /** the page to come back to after signing in again */
  from: string;
  children: React.ReactNode;
  className?: string;
  variant?: "default" | "outline";
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // Back from Stripe restores this page from the back-forward cache, still busy
  useEffect(() => {
    const reset = (e: PageTransitionEvent) => e.persisted && setBusy(false);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  async function go() {
    setBusy(true);
    setMessage(null);
    const res = await fetch(tier ? "/api/billing/checkout" : "/api/billing/portal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: tier ? JSON.stringify({ tier }) : flow ? JSON.stringify({ flow }) : undefined,
    }).catch(() => null);
    const next = billingNext(res?.status ?? null, await res?.json().catch(() => null), from);
    if ("go" in next) {
      window.location.assign(next.go); // busy stays on while the browser leaves
      return;
    }
    setMessage(next.message);
    setBusy(false);
  }

  return (
    <div>
      <Button className={className} variant={variant} onClick={go} disabled={busy} aria-busy={busy}>
        {busy ? "Opening…" : children}
      </Button>
      {message ? (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {message}
        </p>
      ) : null}
    </div>
  );
}
