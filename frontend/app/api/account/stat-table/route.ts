import { ownerApi, signupEnabled } from "@lib/accountApi";
import { trackActivity } from "@lib/activationServer";
import { auth } from "@lib/auth";
import { statsPost } from "@lib/statTables";

export function POST(req: Request) {
  return statsPost(req, {
    enabled: signupEnabled(),
    owner: async () => (await auth())?.owner,
    send: (call) => ownerApi(call),
    track: trackActivity,
  });
}
