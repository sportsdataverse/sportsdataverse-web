import { auth } from "@lib/auth";
import { ownerApi, signupEnabled } from "@lib/accountApi";
import { graphqlPost, graphFlags } from "@lib/graphqlWorkbench";
import { reserveLiveSlot } from "@lib/liveSlots";

export const maxDuration = 60;

export function POST(request: Request) {
  return graphqlPost(request, {
    enabled: signupEnabled(), flags: graphFlags(), fetch,
    owner: async () => (await auth())?.owner,
    send: call => ownerApi(call),
    reserve: reserveLiveSlot,
  });
}
