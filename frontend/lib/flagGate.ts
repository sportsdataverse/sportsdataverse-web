import { cache } from "react";
import { platformSession, requireOrgMember } from "@lib/platform/auth";
import { ownerApi } from "@lib/accountApi";
import { decide, readPlan, type FlagName } from "@lib/flags";

/**
 * Whether a flag (lib/flags.ts) is on for this request's viewer. Server only.
 * Cached per render in server components, where it shares `platformSession`'s
 * one `auth()` with the page; a route handler re-runs it on every call. Pricing
 * always requires membership. Other flags read the session unless fully
 * on or off. Use force-dynamic on pages that evaluate these flags.
 */
export const isFlagOn = cache(
  async (name: FlagName): Promise<boolean> => {
    // Keep product pages, metadata and pack cross-links inside the plans preview.
    if (name === "pricing" && !(await requireOrgMember())) return false;
    return decide(name, platformSession, ownerPlan);
  }
);

const ownerPlan = cache((owner: string) =>
  readPlan(() => ownerApi({ method: "GET", path: "/v1/me/usage", owner, timeoutMs: 3000 }))
);
