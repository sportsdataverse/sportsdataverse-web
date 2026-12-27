import { ownerApi, signupEnabled } from "@lib/accountApi";
import { auth } from "@lib/auth";
import { workspacePost } from "@lib/workspace";

export function POST(req: Request) {
  return workspacePost(req, {
    enabled: signupEnabled(),
    owner: async () => (await auth())?.owner,
    send: (call) => ownerApi(call),
  });
}
