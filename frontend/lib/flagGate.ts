import { cache } from "react";
import { auth } from "@lib/auth";
import { ownerApi } from "@lib/accountApi";
import { decide, readPlan, type FlagName } from "@lib/flags";

/**
 * Whether a flag (lib/flags.ts) is on for this request's viewer. Server only;
 * cached per request. Unless the flag is `off` or `on`, it reads the session,
 * which makes the page dynamic: give a gated page `export const dynamic =
 * "force-dynamic"`, as the account pages do.
 */
export const isFlagOn = cache(
  (name: FlagName): Promise<boolean> =>
    decide(name, () => auth(), (owner) => ownerPlan(owner))
);

const ownerPlan = cache((owner: string) =>
  readPlan(() => ownerApi({ method: "GET", path: "/v1/me/usage", owner, timeoutMs: 3000 }))
);
