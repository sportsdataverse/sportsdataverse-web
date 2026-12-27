import { auth } from "@lib/auth";
import { ownerApi, signupEnabled } from "@lib/accountApi";
import { finderPost } from "@lib/footballFinder";

export function POST(request: Request) {
  return finderPost(request, {
    enabled: signupEnabled(),
    owner: async () => (await auth())?.owner,
    send: call => ownerApi(call),
  });
}
