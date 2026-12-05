import { accountPost } from "@lib/accountApi";
import { clientIp } from "@lib/routeLimit";

/** Ask for a reset link: sdv-db mails one (or a note) to the address. Throttled per visitor by sdv-db. */
export async function POST(req: Request) {
  return accountPost(req, "/v1/auth/password-reset", ["email"], clientIp(req));
}
