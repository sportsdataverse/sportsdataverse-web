import { ownerApi, signupEnabled } from "@lib/accountApi";
import { auth } from "@lib/auth";
import { privateReportPost } from "@lib/privateReports";

export async function POST(req: Request) {
  return privateReportPost(req, {
    enabled: process.env.SDV_REPORTS_ENABLED === "1" && signupEnabled(),
    owner: async () => (await auth())?.owner,
    send: call => ownerApi(call),
  }, process.env.SDV_NEWSLETTER_PREVIEW === "1");
}
