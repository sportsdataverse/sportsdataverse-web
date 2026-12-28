import { setBudget } from "@lib/keyBudget";
import { designateKey } from "@lib/keyEnvironment";
import { keysPost } from "@lib/accountKeys";
import { keysDeps } from "@lib/accountKeysDeps";

/** A new key for the signed-in owner (sdv-db `POST /v1/me/keys`); its token is shown once. */
export async function POST(req: Request) {
  return keysPost(req, "issue", keysDeps(req));
}

export async function PUT(req: Request) {
  return setBudget(req, keysDeps(req), process.env.SDV_KEY_BUDGETS === "1");
}

export async function PATCH(req: Request) {
  return designateKey(req, keysDeps(req), process.env.SDV_KEY_ENVIRONMENTS === "1");
}
