import { profilePost } from "@lib/accountData";
import { keysDeps } from "@lib/accountKeysDeps";

/** Set or clear the signed-in owner's display name (sdv-db `POST /v1/me/profile`). */
export async function POST(req: Request) {
  return profilePost(req, keysDeps(req, "accountProfile"));
}
