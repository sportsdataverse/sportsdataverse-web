import { exportGet } from "@lib/accountData";
import { keysDeps } from "@lib/accountKeysDeps";

/** The signed-in owner's data as a JSON download (sdv-db `GET /v1/me/export`). */
export async function GET(req: Request) {
  return exportGet(keysDeps(req, "accountData"));
}
