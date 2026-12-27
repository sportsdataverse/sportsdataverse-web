import { ownerApi, signupEnabled } from "@lib/accountApi";
import { analyticsEnabled, trackActivity } from "@lib/activationServer";
import { auth } from "@lib/auth";
import { warehousePost } from "@lib/warehouseQuery";

export function POST(req: Request) {
  return warehousePost(req, {
    enabled: signupEnabled(), owner: async () => (await auth())?.owner,
    send: call => ownerApi(call), track: analyticsEnabled() ? trackActivity : undefined,
  });
}
