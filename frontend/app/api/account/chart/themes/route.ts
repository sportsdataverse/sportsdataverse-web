import { ownerApi, signupEnabled } from "@lib/accountApi";
import { auth } from "@lib/auth";
import { themePost } from "@lib/brandAccess";

export function POST(req: Request) {
  return themePost(req, {
    enabled: signupEnabled() && process.env.NEXT_PUBLIC_SDV_RESEARCH_TOOLS === "1",
    secret: process.env.NEXTAUTH_SECRET,
    config: process.env.SDV_APPROVED_CHART_BRANDS,
    owner: async () => (await auth())?.owner,
    send: call => ownerApi(call),
  });
}
