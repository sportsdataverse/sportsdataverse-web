import { ownerApi, signupEnabled } from "@lib/accountApi";
import { auth } from "@lib/auth";
import { transferPost } from "@lib/transferReport";

export function POST(req: Request) {
  return transferPost(req, {
    enabled: signupEnabled(),
    owner: async () => (await auth())?.owner,
    send: call => ownerApi(call),
  }, { mbb: process.env.SDV_MBB_TRANSFER_FIT_VERSION, wbb: process.env.SDV_WBB_TRANSFER_FIT_VERSION });
}
