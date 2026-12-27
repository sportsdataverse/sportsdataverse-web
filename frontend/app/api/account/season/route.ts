import { ownerApi, signupEnabled } from "@lib/accountApi";
import { trackActivity } from "@lib/activationServer";
import { auth } from "@lib/auth";
import { seasonExport } from "@lib/seasonExport";

export const maxDuration = 300;

export function POST(req: Request) {
  return seasonExport(req, {
    enabled: signupEnabled(),
    owner: async () => (await auth())?.owner,
    send: (call) => ownerApi(call),
    track: trackActivity,
  });
}
