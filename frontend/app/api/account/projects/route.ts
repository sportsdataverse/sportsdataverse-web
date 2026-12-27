import { ownerApi, signupEnabled } from "@lib/accountApi";
import { trackActivity } from "@lib/activationServer";
import { auth } from "@lib/auth";
import { projectsPost } from "@lib/projects";

export function POST(req: Request) {
  return projectsPost(req, {
    enabled: signupEnabled(),
    owner: async () => (await auth())?.owner,
    send: (call) => ownerApi(call),
    track: trackActivity,
  });
}
