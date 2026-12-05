import { NextResponse } from "next/server";
import { auth } from "@lib/auth";
import { billingApi, billingOwner, billingReply } from "@lib/billing";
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
  const res = await billingApi("/v1/billing/portal-session", owner, undefined).catch((e: Error) => {
    console.error(`billing: ${e.message}`); // no proxy key, or the Data API unreachable: a 503 below
    return null;
  });
  const out = billingReply(res?.status ?? 503, await res?.json().catch(() => null));
  return NextResponse.json(out.body, { status: out.status });
}
