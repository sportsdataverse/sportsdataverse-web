"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@components/ui/button";
import { billingBody, billingNext } from "@lib/billing";
import { TIERS, type TierName } from "@lib/tiers";

/**
 * Checkout for `tier`, with how the plan renews and a box the buyer must tick
 * to agree to the terms (ask the owner before changing the words), or the
 * billing portal without one (on its plan picker with `flow="plan"`): asks /api/billing/* for a Stripe URL and goes there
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
  tier?: TierName | "scale";
  flow?: "plan";
  /** the page to come back to after signing in again */
  from: string;
  children: React.ReactNode;
  className?: string;
  variant?: "default" | "outline";
}) {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // Back from Stripe restores this page from the back-forward cache, still busy
  useEffect(() => {
    const reset = (e: PageTransitionEvent) => {
      if (e.persisted) {
        pending.current = false;
        setBusy(false);
      }
    };
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  async function go() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setMessage(null);
    const res = await fetch(tier ? "/api/billing/checkout" : "/api/billing/portal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: billingBody(tier, flow),
      signal: AbortSignal.timeout(25000),
    }).catch(() => null);
    const next = billingNext(res?.status ?? null, await res?.json().catch(() => null), from);
    if ("go" in next) {
      window.location.assign(next.go); // busy stays on while the browser leaves
      return;
    }
    pending.current = false;
    setMessage(next.message);
    setBusy(false);
  }

  const button = (
    <Button className={className} variant={variant} type={tier ? "submit" : "button"} onClick={tier ? undefined : go} disabled={busy} aria-busy={busy}>
      {busy ? "Opening…" : children}
    </Button>
  );
  const alert = message ? (
    <p role="alert" className="mt-2 text-sm text-destructive">
      {message}
    </p>
  ) : null;
  if (!tier) {
    return (
      <div>
        {button}
        {alert}
      </div>
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        go();
      }}
    >
      <p className="text-xs text-muted-foreground">
        <strong className="text-foreground">${tier === "scale" ? 30 : TIERS[tier].priceUsd} a month, billed today and every month until you cancel.</strong>{" "}
        Cancel any time from your{" "}
        <Link className="underline" href="/account">
          account
        </Link>
        ; you keep the plan to the end of the billing period you paid for. We don&apos;t refund part of a month, but Sold through Link, which takes the payment, may refund you within 60 days. Taxes may apply.
      </p>
      <label className="my-3 flex items-start gap-2 text-xs">
        <input type="checkbox" name="terms" required className="mt-0.5 h-4 w-4 shrink-0 rounded border-input text-primary focus:ring-primary/30" />
        <span>
          I agree to the{" "}
          <Link className="underline" href="/api-terms">
            API terms
          </Link>
          , the{" "}
          <Link className="underline" href="/terms">
            Terms of Use
          </Link>{" "}
          and the{" "}
          <Link className="underline" href="/privacy">
            Privacy Policy
          </Link>
          .
        </span>
      </label>
      {button}
      {alert}
    </form>
  );
}
