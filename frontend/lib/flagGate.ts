import { cache } from "react";
import { platformSession } from "@lib/platform/auth";
import { ownerApi } from "@lib/accountApi";
import { decide, readPlan, type FlagName } from "@lib/flags";

/**
 * Whether a flag (lib/flags.ts) is on for this request's viewer. Server only.
 * Cached per render in server components, where it shares `platformSession`'s
 * one `auth()` with the page; a route handler re-runs it on every call. Unless
 * the flag is `off` or `on`, it reads the session, which makes the page
 * dynamic: give a gated page `export const dynamic = "force-dynamic"`.
 */
export const isFlagOn = cache(
  (name: FlagName): Promise<boolean> =>
    decide(name, () => platformSession(), (owner) => ownerPlan(owner))
);

const ownerPlan = cache((owner: string) =>
  readPlan(() => ownerApi({ method: "GET", path: "/v1/me/usage", owner, timeoutMs: 3000 }))
);
