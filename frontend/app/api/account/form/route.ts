import { ownerApi, signupEnabled } from "@lib/accountApi";
import { auth } from "@lib/auth";
import { formPost } from "@lib/playerFormApi";

export function POST(req: Request) {
  return formPost(req, {
    enabled: signupEnabled(),
    owner: async () => (await auth())?.owner,
    send: call => ownerApi(call),
  });
}
