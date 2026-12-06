import { securityPost } from "@lib/accountSecurity";
import { keysDeps } from "@lib/accountKeysDeps";

/** Change the signed-in owner's password (sdv-db `POST /v1/me/password`); ends every session. */
export async function POST(req: Request) {
  return securityPost(req, "password", keysDeps(req, "accountSecurity"));
}
