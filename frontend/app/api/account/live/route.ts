import { ownerApi, signupEnabled } from "@lib/accountApi";
import { auth } from "@lib/auth";
import { configuredFeed } from "@lib/liveSource";
import { reserveLiveSlot } from "@lib/liveSlots";
import { liveGet } from "@lib/liveStream";

export const maxDuration = 60;

export function GET(req: Request) {
  return liveGet(req, {
    enabled: signupEnabled(),
    owner: async () => (await auth())?.owner,
    send: call => ownerApi(call),
    reserve: reserveLiveSlot,
    feed: configuredFeed(),
  });
}
