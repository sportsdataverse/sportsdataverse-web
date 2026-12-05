import { auth } from "@lib/auth";
import { ownerApi, signupEnabled } from "@lib/accountApi";
import type { KeysDeps } from "@lib/accountKeys";
import { LIMITS, clientIp, rateLimited } from "@lib/routeLimit";

/** The live dependencies of the `/api/account/keys*` handlers. */
export function keysDeps(req: Request): KeysDeps {
  return {
    enabled: signupEnabled(),
    owner: async () => (await auth())?.owner,
    limited: async (owner) =>
      (await rateLimited(`accountKeysIp:${clientIp(req)}`, LIMITS.accountKeysIp)) ??
      (await rateLimited(`accountKeys:${owner}`, LIMITS.accountKeys)),
    send: (owner, method, path, body) => ownerApi({ method, path, owner, body }),
  };
}
