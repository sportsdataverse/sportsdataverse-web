import { ownerApi, signupEnabled } from "@lib/accountApi";
import { auth } from "@lib/auth";
import { projectionPost } from "@lib/projectionReport";

export function POST(req: Request) {
  return projectionPost(req, {
    enabled: signupEnabled(),
    owner: async () => (await auth())?.owner,
    send: call => ownerApi(call),
  });
}
