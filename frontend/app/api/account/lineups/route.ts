import { auth } from "@lib/auth";
import { ownerApi, signupEnabled } from "@lib/accountApi";
import { lineupPost } from "@lib/lineups";

export function POST(request: Request) {
  return lineupPost(request, {
    enabled: signupEnabled(),
    owner: async () => (await auth())?.owner,
    send: call => ownerApi(call),
  });
}
