import { keysPost } from "@lib/accountKeys";
import { keysDeps } from "@lib/accountKeysDeps";

/** Revoke one of the signed-in owner's keys (sdv-db `POST /v1/me/keys/{id}/revoke`). */
export async function POST(req: Request) {
  return keysPost(req, "revoke", keysDeps(req));
}
