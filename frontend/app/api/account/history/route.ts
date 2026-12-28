import { auth } from "@lib/auth";
import { ownerApi, signupEnabled } from "@lib/accountApi";
import { historyPost } from "@lib/history";

export function POST(req: Request) {
  return historyPost(req, {
    enabled: signupEnabled(),
    owner: async () => (await auth())?.owner,
    send: call => ownerApi({ ...call, signal: req.signal }),
  }, process.env.SDV_HISTORY_NBA_REPORTS_APPROVED === "1", process.env.SDV_SPORTS_LABS === "1");
}
