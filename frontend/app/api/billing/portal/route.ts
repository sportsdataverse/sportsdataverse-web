import { auth } from "@lib/auth";
import { billingPost } from "@lib/billing";
import { LIMITS, rateLimited } from "@lib/routeLimit";

/**
 * POST -> {"success": true, "url": <Stripe Customer Portal>} for the signed-in
 * account (change plan, card, invoices, cancel). 404 before its first checkout.
 * Body `{"flow": "plan"}` opens the portal on its plan picker instead.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  return billingPost("portal", await auth(), body, {
    limited: (owner) => rateLimited(`billing:${owner}`, LIMITS.billing),
  });
}
