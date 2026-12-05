import { accountPost } from "@lib/accountApi";
import { clientIp } from "@lib/routeLimit";

/** The mailbox holder sets the password with the link sdv-db mailed; creates the account. Throttled per visitor by sdv-db. */
export async function POST(req: Request) {
  return accountPost(req, "/v1/auth/verify-email", ["token", "password"], clientIp(req));
}
