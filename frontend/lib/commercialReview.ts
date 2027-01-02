import { isStaff, type StaffSession } from "./staff.ts";

// Keep the draft separate from the public pricing, terms and signup switches.
// A production host must never expose review copy, even to a signed-in reviewer.
export function commercialReview(session: StaffSession, env: Record<string, string | undefined> = process.env) {
  return (env.VERCEL_ENV === "preview" || (!env.VERCEL_ENV && env.NODE_ENV === "development")) &&
    env.SDV_COMMERCIAL_REVIEW === "1" && isStaff(session, env);
}

export const useCases = [
  ["Internal analysis", "Model performance or compare teams for your organization. Limit key access to the people named in the order form."],
  ["A chart in your product", "Show selected values or your own analysis. Keep API keys on the server and check source-specific display permissions."],
  ["A downloadable data feed", "No plan includes redistribution. Obtain separate written permission before delivering API rows to another organization."],
  ["An open release", "Check the license that accompanies the release file. Downloading through the API does not extend the rights in that file."],
] as const;
