import { signupEnabled, ownerApi } from "@lib/accountApi";
import { auth } from "@lib/auth";
import { dailySource } from "@lib/dailyDigest";
import { boardPost } from "@lib/boardAccess";
export function POST(req: Request) {
  return boardPost(req, {
    daily: dailySource, enabled: signupEnabled(), secret:process.env.NEXTAUTH_SECRET ?? "",
    owner:async()=>(await auth())?.owner, send:call=>ownerApi(call),
  });
}
