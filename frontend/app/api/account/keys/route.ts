import { keysPost } from "@lib/accountKeys";
import { keysDeps } from "@lib/accountKeysDeps";

/** A new key for the signed-in owner (sdv-db `POST /v1/me/keys`); its token is shown once. */
export async function POST(req: Request) {
  return keysPost(req, "issue", keysDeps(req));
}
