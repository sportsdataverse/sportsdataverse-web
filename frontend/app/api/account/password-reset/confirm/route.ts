import { accountPost } from "@lib/accountApi";
import { clientIp } from "@lib/routeLimit";

/** Set a new password with a reset link. Throttled per visitor by sdv-db. */
export async function POST(req: Request) {
  return accountPost(req, "/v1/auth/password-reset/confirm", ["token", "password"], clientIp(req));
}
