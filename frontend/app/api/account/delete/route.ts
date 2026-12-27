import { deletePost } from "@lib/accountData";
import { trackActivity } from "@lib/activationServer";
import { keysDeps } from "@lib/accountKeysDeps";

/** Delete the signed-in owner's account for good (sdv-db `POST /v1/me/delete`). */
export async function POST(req: Request) {
  return deletePost(req, keysDeps(req, "accountDelete"), owner => trackActivity(owner, "delete"));
}
