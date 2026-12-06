import { keysPost } from "@lib/accountKeys";
import { keysDeps } from "@lib/accountKeysDeps";

/** A new token for one of the signed-in owner's keys (sdv-db `POST /v1/me/keys/{id}/rotate`). */
export async function POST(req: Request) {
  return keysPost(req, "rotate", keysDeps(req));
}
