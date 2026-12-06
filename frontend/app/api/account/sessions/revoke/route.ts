import { securityPost } from "@lib/accountSecurity";
import { keysDeps } from "@lib/accountKeysDeps";

/** Sign the owner out everywhere (sdv-db `POST /v1/me/sessions/revoke`); API keys keep working. */
export async function POST(req: Request) {
  return securityPost(req, "revoke", keysDeps(req, "accountSessions"));
}
