import { ownerApi, signupEnabled } from "@lib/accountApi";
import { auth } from "@lib/auth";
import { chartPost } from "@lib/chartExport";

export function POST(req: Request) {
  return chartPost(req, {
    enabled: signupEnabled(),
    owner: async () => (await auth())?.owner,
    send: call => ownerApi(call),
  });
}
