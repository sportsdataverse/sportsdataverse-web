import { auth } from "@lib/auth";
import { ownerApi, signupEnabled } from "@lib/accountApi";
import { feedbackPost } from "@lib/feedback";
import { LIMITS, clientIp, rateLimited } from "@lib/routeLimit";

/**
 * The feedback widget: sdv-db `POST /v1/me/feedback`, for the signed-in owner,
 * through the site proxy (sdv-db#315). Same-origin only (proxy.ts, #146) and
 * throttled per IP and per owner on top of sdv-db's own cap. Off (404) until
 * customer accounts are on.
 */
export async function POST(req: Request) {
  return feedbackPost(req, {
    enabled: signupEnabled(),
    owner: async () => (await auth())?.owner,
    limited: async (owner) =>
      (await rateLimited(`feedbackIp:${clientIp(req)}`, LIMITS.feedbackIp)) ??
      (await rateLimited(`feedback:${owner}`, LIMITS.feedback)),
    send: (owner, body) => ownerApi({ method: "POST", path: "/v1/me/feedback", owner, body, createAccount: true }),
  });
}
