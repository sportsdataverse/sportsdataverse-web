import { accountPost } from "@lib/accountApi";
import { clientIp } from "@lib/routeLimit";

/** Start an account: sdv-db mails a verify link (or a note) to the address. Throttled per visitor by sdv-db. */
export async function POST(req: Request) {
  return accountPost(req, "/v1/auth/register", ["email"], clientIp(req));
}
