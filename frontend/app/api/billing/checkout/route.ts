import { NextResponse } from "next/server";
import { auth } from "@lib/auth";
import { billingOwner, billingReply, isPlan } from "@lib/billing";
import { keysApi } from "@lib/platform/keys-server";
import { LIMITS, rateLimited } from "@lib/routeLimit";

/**
 * POST {"tier": "plus" | "pro" | "team"} -> {"success": true, "url": <Stripe Checkout>}
 * for the signed-in account. The owner comes from the session, never the body.
 * See lib/billing.ts for the browser side.
 */
export async function POST(req: Request) {
  const owner = billingOwner(await auth());
  if (!owner) {
    return NextResponse.json(
      { success: false, error: "signed_out", message: "Sign in to buy a plan." },
      { status: 401 }
    );
  }
  const body = (await req.json().catch(() => null)) as { tier?: unknown } | null;
  if (!isPlan(body?.tier)) {
    return NextResponse.json(
      { success: false, error: "bad_tier", message: "Choose plus, pro or team." },
      { status: 422 }
    );
  }
  const limited = await rateLimited(`billing:${owner}`, LIMITS.billing);
  if (limited) return limited;
  const res = await keysApi("/v1/billing/checkout-session", {
    method: "POST",
    headers: { "X-SDV-Owner": owner }, // the admin key acts for the signed-in owner
    body: JSON.stringify({ tier: body.tier }),
  }).catch(() => null); // Data API unreachable: a 503 below, not a crash
  const out = billingReply(res?.status ?? 503, await res?.json().catch(() => null));
  return NextResponse.json(out.body, { status: out.status });
}
