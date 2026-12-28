import { ownerApi, signupEnabled } from "@lib/accountApi";
import { auth } from "@lib/auth";
import { publicationPost } from "@lib/publicationExport";
export function POST(req: Request) {
  return publicationPost(req, {
    enabled: signupEnabled() && process.env.SDV_PUBLISHING_TOOLS === "1",
    owner: async () => (await auth())?.owner,
    send: (call) => ownerApi(call),
  });
}
