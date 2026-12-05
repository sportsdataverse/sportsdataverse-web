import { auth } from "@lib/auth";
import { billingPost } from "@lib/billing";
import { LIMITS, rateLimited } from "@lib/routeLimit";

/**
 * POST -> {"success": true, "url": <Stripe Customer Portal>} for the signed-in
 * account (change plan, card, invoices, cancel). 404 before its first checkout.
 */
export async function POST() {
  return billingPost("portal", await auth(), null, {
    limited: (owner) => rateLimited(`billing:${owner}`, LIMITS.billing),
  });
}
