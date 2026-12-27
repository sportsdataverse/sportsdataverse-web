import { auth } from "@lib/auth";
import { ownerApi, signupEnabled } from "@lib/accountApi";
import { scoutingPost } from "@lib/scoutingReport";
import { loadScoutingStore } from "@lib/scoutingStore";

export function POST(req: Request) {
  return scoutingPost(req, {
    enabled: process.env.SDV_SCOUTING_PILOT === "1" && signupEnabled(),
    owner: async () => (await auth())?.owner,
    send: call => ownerApi(call),
    versions: { mbb: process.env.SDV_MBB_TRANSFER_FIT_VERSION, wbb: process.env.SDV_WBB_TRANSFER_FIT_VERSION },
    store: {
      read: async (owner, id) => (await loadScoutingStore()).read(owner, id),
      save: async change => (await loadScoutingStore()).save(change),
    },
  });
}
