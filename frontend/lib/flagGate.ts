import { cache } from "react";
import { auth } from "@lib/auth";
import { ownerApi } from "@lib/accountApi";
import { audience, flagOn, needsPlan, type FlagName } from "@lib/flags";

/**
 * Whether a flag (lib/flags.ts) is on for this request's viewer. Server only;
 * cached per request. A flag that is off reads neither the session nor sdv-db,
 * so the public path is what it was before the flag existed.
 */
export const isFlagOn = cache(async (name: FlagName): Promise<boolean> => {
  const a = audience(name);
  if (a.everyone) return true;
  if (!a.admin) return false; // off: member and plan audiences always include admins
  const session = await auth();
  if (!session) return false;
  const plan = needsPlan(a) && session.owner ? await ownerPlan(session.owner) : null;
  return flagOn(name, { isOrgMember: session.isOrgMember, role: session.role, plan });
});

/** sdv-db's tier for the owner, as /account reads it; null when it has none or the read fails. */
const ownerPlan = cache(async (owner: string): Promise<string | null> => {
  try {
    const res = await ownerApi({ method: "GET", path: "/v1/me/usage", owner, timeoutMs: 3000 });
    if (!res.ok) return null;
    const tier = ((await res.json()) as { tier?: unknown }).tier;
    return typeof tier === "string" ? tier : null;
  } catch {
    return null; // fail closed: a plan flag stays off when sdv-db can't say
  }
});
