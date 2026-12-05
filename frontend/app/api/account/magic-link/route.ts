import { accountPost } from "@lib/accountApi";
import { clientIp } from "@lib/routeLimit";

/**
 * Email a one-use sign-in link: sdv-db mints and mails it (sdv-db#330), and
 * answers the same 202 for every address. Throttled per visitor by sdv-db.
 */
export async function POST(req: Request) {
  return accountPost(req, "/v1/auth/magic-link", ["email"], clientIp(req));
}
