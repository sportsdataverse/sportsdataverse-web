import { NextResponse } from "next/server";
import { auth } from "@lib/auth";
import { billingOwner, billingReply } from "@lib/billing";
import { keysApi } from "@lib/platform/keys-server";
import { LIMITS, rateLimited } from "@lib/routeLimit";

/**
 * POST -> {"success": true, "url": <Stripe Customer Portal>} for the signed-in
 * account (change plan, card, invoices, cancel). 404 before its first checkout.
 */
export async function POST() {
  const owner = billingOwner(await auth());
  if (!owner) {
    return NextResponse.json(
      { success: false, error: "signed_out", message: "Sign in to manage your plan." },
      { status: 401 }
    );
  }
  const limited = await rateLimited(`billing:${owner}`, LIMITS.billing);
  if (limited) return limited;
  const res = await keysApi("/v1/billing/portal-session", {
    method: "POST",
    headers: { "X-SDV-Owner": owner }, // the admin key acts for the signed-in owner
  }).catch(() => null); // Data API unreachable: a 503 below, not a crash
  const out = billingReply(res?.status ?? 503, await res?.json().catch(() => null));
  return NextResponse.json(out.body, { status: out.status });
}
