import { auth } from "@lib/auth";
import { ownerApi, signupEnabled } from "@lib/accountApi";
import type { KeysDeps } from "@lib/accountKeys";
import { LIMITS, clientIp, rateLimited } from "@lib/routeLimit";

/** The live dependencies of the `/api/account/*` handlers; `limit` names the owner's budget. */
export function keysDeps(req: Request, limit: "accountKeys" | "accountPassword" | "accountSessions" | "accountProfile" | "accountData" | "accountDelete" = "accountKeys"): KeysDeps {
  return {
    enabled: signupEnabled(),
    owner: async () => (await auth())?.owner,
    limited: async (owner) =>
      (await rateLimited(`accountKeysIp:${clientIp(req)}`, LIMITS.accountKeysIp)) ??
      (await rateLimited(`${limit}:${owner}`, LIMITS[limit])),
    send: (owner, method, path, body) => ownerApi({ method, path, owner, body, clientIp: clientIp(req) }),
  };
}
