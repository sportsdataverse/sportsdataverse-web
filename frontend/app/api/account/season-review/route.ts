import { signupEnabled, ownerApi } from "@lib/accountApi";
import { auth } from "@lib/auth";
import { reviewPost } from "@lib/rosterReview";

export function POST(req: Request) {
  return reviewPost(req, {
    enabled: signupEnabled(),
    owner: async () => (await auth())?.owner,
    send: (call) => ownerApi({ ...call, signal: req.signal }),
  });
}
