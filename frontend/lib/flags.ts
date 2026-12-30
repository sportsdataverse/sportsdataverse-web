/**
 * Preview and feature flags, checked on the server (SDV launch L10).
 *
 * A flag is off for everyone until the owner turns it on. The owner flips it
 * in Vercel's environment (owner-only flips, 2026-12-05), one variable a flag:
 *
 *   SDV_FLAG_<NAME>=off             nobody (the default when unset)
 *   SDV_FLAG_<NAME>=admin           org admins
 *   SDV_FLAG_<NAME>=member          org members, admins included
 *   SDV_FLAG_<NAME>=pro,team        accounts on those Data API plans, and admins
 *   SDV_FLAG_<NAME>=member,plus     any mix of the above
 *   SDV_FLAG_<NAME>=on              everyone, signed in or not
 *
 * <NAME> is the flag's name upper-cased (`pricing` reads `SDV_FLAG_PRICING`).
 * `pricing` is the launch switch for the Data API's plans: at `on`, /pricing, the
 * comparison and /products/api open to everyone, drop their noindex, join the
 * sitemap, and the nav, footer and /account link them. Short of `on`, flagGate.ts
 * requires org membership whatever the audience says, and members see /pricing itself.
 * Separate tokens with commas: `pro team` is one unknown token. Admins see every flag that is not off, so a plan-only
 * flag can still be checked before anyone buys that plan. Plans match exactly,
 * with no ranking: `pro` is off for `team` (Live), so list every plan it is for. A token
 * this file doesn't know is ignored, with a warning: a typo turns a flag off,
 * never on. A plan token matches sdv-db's account tier exactly: `free` is not
 * "signed in" (Academic accounts are `academic`, and a GitHub sign-in with no
 * Data API account has no plan at all).
 *
 * Roles come from the session the site already signs (`isOrgMember`, `role`;
 * types/next-auth.d.ts), and the plan from sdv-db's `GET /v1/me/usage` `tier`,
 * the same read /account makes (lib/accountKeys.ts `loadAccount`). This file
 * has neither import, so test/flags.test.ts loads it under node --test;
 * lib/flagGate.ts reads the session and the plan for a request.
 *
 * A flip takes effect at the next deploy: change the variable in Vercel, then
 * redeploy. A deployment keeps the value it was built with, so an old preview
 * URL never changes. Set it for Production only unless previews should show it.
 */

import type { TierName } from "./tiers.ts";

/** Every flag the site checks. Add one here before reading it. */
export const FLAGS = {
  /** L6: the Data API's pages: /pricing, /pricing/compare and /products/api. `on` at paid launch. */
  pricing: "The Data API plan comparison and product page",
  /** The data pack and AI kit pages, /products/data-packs and /products/ai-kit (owner, 2026-12-11). */
  packs: "The data pack and AI kit pages",
  /** S7 (ACC-2026-0161): /api-docs, the public Data API reference. `on` at paid launch. */
  api_docs: "The public API reference (/api-docs)",
  /** ACC-2026-0373: /api-docs/graphql, the guide for keys with GraphQL access. `team,commercial` shows it to those plans only. */
  graphql_docs: "The GraphQL guide (/api-docs/graphql)",
} as const;

export type FlagName = keyof typeof FLAGS;

const PLANS: readonly TierName[] = ["free", "academic", "plus", "pro", "team", "commercial"];

/** Who a flag is on for, parsed from its variable. */
export type Audience = { everyone: boolean; admin: boolean; member: boolean; plans: TierName[] };

/** The viewer as the flag sees them; signed out is `{}`. */
export type Viewer = {
  isOrgMember?: boolean;
  role?: "admin" | "member" | null;
  /** sdv-db's tier for the session's owner, or null when it has none or it couldn't be read. */
  plan?: string | null;
};

type Env = Record<string, string | undefined>;

export const flagVar = (name: FlagName) => `SDV_FLAG_${name.toUpperCase()}`;

const warned = new Set<string>();

export function audience(name: FlagName, env: Env = process.env): Audience {
  const out: Audience = { everyone: false, admin: false, member: false, plans: [] };
  const tokens = (env[flagVar(name)] ?? "").toLowerCase().split(",").map((t) => t.trim());
  if (tokens.includes("off")) return out; // off wins over anything listed with it
  for (const t of tokens) {
    if (t === "on") out.everyone = true;
    else if (t === "admin") out.admin = true;
    else if (t === "member") out.member = true;
    else if ((PLANS as readonly string[]).includes(t)) out.plans.push(t as TierName);
    else if (t && t !== "off" && !warned.has(`${name}:${t}`)) {
      warned.add(`${name}:${t}`);
      console.warn(`${flagVar(name)}: ignoring unknown token "${t}"`);
    }
  }
  if (out.member || out.plans.length) out.admin = true; // admins preview every flag that isn't off
  return out;
}

/** True when deciding needs the viewer's plan: skip sdv-db's read otherwise. */
export const needsPlan = (a: Audience) => !a.everyone && a.plans.length > 0;

export function flagOn(name: FlagName, viewer: Viewer, env: Env = process.env): boolean {
  const a = audience(name, env);
  if (a.everyone) return true;
  const member = viewer.isOrgMember === true;
  if (a.admin && member && viewer.role === "admin") return true;
  if (a.member && member) return true;
  return typeof viewer.plan === "string" && (a.plans as string[]).includes(viewer.plan.trim().toLowerCase());
}

/** What `decide` needs from the session: the signed fields, nothing from the request. */
export type SessionLike = { isOrgMember?: boolean; role?: "admin" | "member" | null; owner?: string } | null;

/**
 * The whole decision for one request, with the session and sdv-db passed in
 * (lib/flagGate.ts passes `auth()` and `ownerApi`). Off reads neither; `on`
 * reads neither; a role that decides it skips the plan read, so admins, and
 * members on a flag that lists `member`, never wait on sdv-db. Each plan read
 * is one sdv-db account read and one token from the owner's proxy rate bucket.
 */
export async function decide(
  name: FlagName,
  session: () => Promise<SessionLike>,
  plan: (owner: string) => Promise<string | null>,
  env: Env = process.env
): Promise<boolean> {
  const a = audience(name, env);
  if (a.everyone) return true;
  if (!a.admin) return false; // off: member and plan audiences always include admins
  const s = await session();
  if (!s) return false;
  const viewer: Viewer = { isOrgMember: s.isOrgMember, role: s.role };
  if (flagOn(name, viewer, env)) return true;
  if (!needsPlan(a) || !s.owner) return false;
  return flagOn(name, { ...viewer, plan: await plan(s.owner) }, env);
}

/**
 * The owner's tier from sdv-db's `GET /v1/me/usage`, as /account reads it.
 * Null when the account has none, the answer is odd, or the call fails: a
 * plan flag then stays off.
 */
export async function readPlan(get: () => Promise<Response>): Promise<string | null> {
  try {
    const res = await get();
    if (!res.ok) {
      console.warn(`flag plan read: HTTP ${res.status}`);
      return null;
    }
    const tier = ((await res.json()) as { tier?: unknown } | null)?.tier;
    return typeof tier === "string" ? tier : null;
  } catch (e) {
    console.warn(`flag plan read failed: ${(e as Error).message}`);
    return null;
  }
}
