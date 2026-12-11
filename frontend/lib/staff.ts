/**
 * The staff role (owner decision 6, 2026-12-07; ACC-2026-0162): who may view Data API
 * accounts and change their tier on /platform/staff.
 *
 * Staff are active sportsdataverse org members who are either org admins or named in
 * `SDV_STAFF_LOGINS` (comma-separated GitHub logins, any case). The list lets someone
 * hold the role without GitHub org-owner rights. No imports, so test/staff.test.ts
 * loads it under node --test; lib/platform/auth.ts builds the request gates on it.
 */

type Env = Record<string, string | undefined>;

export type StaffSession = {
  isOrgMember?: boolean;
  role?: "admin" | "member" | null;
  login?: string | null;
} | null;

export function staffLogins(env: Env = process.env): Set<string> {
  return new Set(
    (env.SDV_STAFF_LOGINS ?? "")
      .split(",")
      .map((l) => l.trim().replace(/^@/, "").toLowerCase())
      .filter(Boolean)
  );
}

export function isStaff(session: StaffSession, env: Env = process.env): boolean {
  if (!session?.isOrgMember) return false;
  if (session.role === "admin") return true;
  const login = session.login?.trim().toLowerCase();
  return Boolean(login) && staffLogins(env).has(login!);
}

/** Tiers a staff member may set: sdv-db's `TIERS` (tiers.py), which re-checks every name. */
export const STAFF_TIERS = ["free", "academic", "plus", "pro", "team", "commercial", "internal"] as const;

export type TierChange = {
  owner: string;
  tier: string;
  reason: string;
  quota_per_month: number | null;
  rate_per_min: number | null;
};

// An email owner becomes one URL segment, percent-encoded by the routes: sdv-db allows
// ? # % in the part before the @, and no slash survives as a path segment.
const OWNER = /^(gh:[a-z0-9][a-z0-9-]{0,38}|email:[^\s@/\\]+@[^\s@/?#%\\]+)$/;

/** The overrides land in Postgres `integer` columns: above this sdv-db answers 500. */
export const OVERRIDE_MAX = 2_147_483_647;

function override(v: unknown, min: number): number | null | undefined {
  if (v === null || v === undefined || v === "") return null;
  const n = v as number;
  return Number.isSafeInteger(n) && n >= min && n <= OVERRIDE_MAX ? n : undefined;
}

/**
 * An override typed in the staff dialog: "" clears it (null), digits are the number,
 * anything else is `undefined` (invalid). "1,000", "1e3" and "0x10" are invalid rather
 * than NaN, which JSON would send as null and so silently clear the override.
 */
export function parseOverride(text: string, min: number): number | null | undefined {
  const t = text.trim();
  if (t === "") return null;
  if (!/^\d+$/.test(t)) return undefined;
  return override(Number(t), min);
}

type Refusal = { error: string; status: number };

/**
 * The account and the reason of a staff change (tier, suspend) read from a request
 * body, or why it is refused. `actor` is the staff login: nobody changes their own
 * account here. `updated_by` is never read.
 */
export function ownerAction(body: unknown, actor: string): { owner: string; reason: string } | Refusal {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const owner = typeof b.owner === "string" ? b.owner.trim().toLowerCase() : "";
  if (!OWNER.test(owner)) return { error: "owner must be gh:<login> or email:<address>", status: 422 };
  // ponytail: the session carries only the GitHub login, so an account keyed
  // email:<the staff member's address> is not caught here; the audit trail still names them.
  if (owner === `gh:${actor.trim().toLowerCase()}`) {
    return { error: "Staff can't change their own account.", status: 403 };
  }
  const reason = typeof b.reason === "string" ? b.reason.trim() : "";
  if (reason.length < 3 || reason.length > 500) {
    return { error: "Give a reason (3 to 500 characters); it goes in the audit trail.", status: 422 };
  }
  return { owner, reason };
}

/**
 * Whether the staff member `actor` may release the hold on subscription `id`, given
 * sdv-db's holds list: a release gives the paid tier back, so it is a change to that
 * account like any other, and nobody makes one to their own.
 */
// ponytail: as ownerAction, a hold on email:<the staff member's address> is not caught
export function holdRelease(holds: unknown, id: string, actor: string): { ok: true } | Refusal {
  const list = (holds as { holds?: { subscription_id?: unknown; owner?: unknown }[] } | null)?.holds;
  const held = Array.isArray(list) ? list.find((h) => h?.subscription_id === id) : undefined;
  if (!held) return { error: "No such hold.", status: 404 };
  if (held.owner === `gh:${actor.trim().toLowerCase()}`) {
    return { error: "Staff can't change their own account.", status: 403 };
  }
  return { ok: true };
}

/**
 * One page of the staff Feedback list and the cursor of the next older one (`null`: none).
 * Customer feedback is paged by sdv-db (`nextBeforeId`). The Game on Paper mirror arrives
 * whole and is cut here, `turned` pages in; its "cursor" is 0, a marker that is never sent.
 */
// ponytail: client-side pages for the mirror; give its sdv-db route a cursor if it grows
export function feedbackPage<T>(
  all: T[],
  turned: number,
  mirror: boolean,
  nextBeforeId: number | null | undefined,
  size: number
): { entries: T[]; older: number | null } {
  if (!mirror) return { entries: all, older: nextBeforeId ?? null };
  return {
    entries: all.slice(turned * size, (turned + 1) * size),
    older: all.length > (turned + 1) * size ? 0 : null,
  };
}

/** A staff tier change read from a request body, or why it is refused. */
export function tierChange(body: unknown, actor: string): TierChange | Refusal {
  const act = ownerAction(body, actor);
  if ("error" in act) return act;
  const b = body as Record<string, unknown>;
  const tier = typeof b.tier === "string" ? b.tier : "";
  if (!(STAFF_TIERS as readonly string[]).includes(tier)) {
    return { error: `tier must be one of ${STAFF_TIERS.join(", ")}`, status: 422 };
  }
  const quota = override(b.quota_per_month, 0);
  const rate = override(b.rate_per_min, 1);
  if (quota === undefined || rate === undefined) {
    return { error: "Overrides are whole numbers (quota 0 or more, rate 1 or more), or empty.", status: 422 };
  }
  return { ...act, tier, quota_per_month: quota, rate_per_min: rate };
}
