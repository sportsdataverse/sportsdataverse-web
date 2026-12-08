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

// No path, query, fragment or escape characters in an email owner: it becomes a URL segment.
const OWNER = /^(gh:[a-z0-9][a-z0-9-]{0,38}|email:[^\s@/?#%\\]+@[^\s@/?#%\\]+)$/;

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

/**
 * A staff tier change read from a request body, or why it is refused. `actor` is the
 * staff login: nobody changes their own account here. `updated_by` is never read.
 */
export function tierChange(
  body: unknown,
  actor: string
): TierChange | { error: string; status: number } {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const owner = typeof b.owner === "string" ? b.owner.trim().toLowerCase() : "";
  if (!OWNER.test(owner)) return { error: "owner must be gh:<login> or email:<address>", status: 422 };
  // ponytail: the session carries only the GitHub login, so an account keyed
  // email:<the staff member's address> is not caught here; the audit trail still names them.
  if (owner === `gh:${actor.trim().toLowerCase()}`) {
    return { error: "Staff can't change their own account's tier.", status: 403 };
  }
  const tier = typeof b.tier === "string" ? b.tier : "";
  if (!(STAFF_TIERS as readonly string[]).includes(tier)) {
    return { error: `tier must be one of ${STAFF_TIERS.join(", ")}`, status: 422 };
  }
  const reason = typeof b.reason === "string" ? b.reason.trim() : "";
  if (reason.length < 3 || reason.length > 500) {
    return { error: "Give a reason (3 to 500 characters); it goes in the audit trail.", status: 422 };
  }
  const quota = override(b.quota_per_month, 0);
  const rate = override(b.rate_per_min, 1);
  if (quota === undefined || rate === undefined) {
    return { error: "Overrides are whole numbers (quota 0 or more, rate 1 or more), or empty.", status: 422 };
  }
  return { owner, tier, reason, quota_per_month: quota, rate_per_min: rate };
}
