import { signupEnabled } from "@lib/accountApi";
import { auth } from "@lib/auth";
import { billingPost } from "@lib/billing";
import { LIMITS, rateLimited } from "@lib/routeLimit";

/**
 * POST {"tier": "plus" | "pro" | "team", "terms_version": <lib/billing.ts TERMS_VERSION>} -> {"success": true, "url": <Stripe Checkout>}
 * for the signed-in account. The owner comes from the session, never the body.
 * See lib/billing.ts for the browser side.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  return billingPost("checkout", await auth(), body, {
    signupOpen: signupEnabled,
    limited: (owner) => rateLimited(`billing:${owner}`, LIMITS.billing),
  });
}
