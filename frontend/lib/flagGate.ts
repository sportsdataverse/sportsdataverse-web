import { cache } from "react";
import { platformSession, requireOrgMember } from "@lib/platform/auth";
import { ownerApi } from "@lib/accountApi";
import { audience, decide, readPlan, type FlagName } from "@lib/flags";

/**
 * Whether a flag (lib/flags.ts) is on for this request's viewer. Server only.
 * Cached per render in server components, where it shares `platformSession`'s
 * one `auth()` with the page; a route handler re-runs it on every call. Reads
 * the session unless the flag is fully on or off, except that `pricing` short of
 * `on` always needs membership. Use force-dynamic on pages that evaluate these flags.
 */
export const isFlagOn = cache(
  async (name: FlagName): Promise<boolean> => {
    // Until SDV_FLAG_PRICING=on, the launch switch, the plans pages stay a members' preview.
    if (name === "pricing" && !audience("pricing").everyone && !(await requireOrgMember())) return false;
    return decide(name, platformSession, ownerPlan);
  }
);

const ownerPlan = cache((owner: string) =>
  readPlan(() => ownerApi({ method: "GET", path: "/v1/me/usage", owner, timeoutMs: 3000 }))
);
