// Disposable trial only. The HTTP client never supplies a roster or a membership decision.
import { createHash } from "node:crypto";
import { localPool } from "./bookmark-copy.ts";

type Provider = { provider: string; type: string; providerAccountId: string };
type Profile = { id?: unknown; login?: unknown };
type Principal = { provider: "github"; login: string; isOrgMember: true; user: { id: string } };
type Membership = { state?: unknown; organization?: { login?: unknown } };
type Lookup = (access: string) => Promise<{ profile: Profile; membership: Membership }>;
type ReviewedFixture = { subject: string; login: string; actor: string };

// A synthetic alias fits the disposable roster. This is not a secret or
// evidence of ownership. Never use it to derive the stable account ID.
export function fixtureAlias(handle: string): string {
  if (handle.length > 39 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(handle)) throw new Error("Invalid fixture login");
  return "source-" + createHash("sha256").update(handle.toLowerCase()).digest("hex").slice(0, 24);
}

function profileFixture(profile: Profile | undefined): Principal | null {
  const id = profile?.id;
  const login = profile?.login;
  if (
    typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0 ||
    typeof login !== "string"
  ) return null;
  let alias: string;
  try {
    alias = fixtureAlias(login);
  } catch {
    return null;
  }
  return {
    provider: "github", isOrgMember: true, login: alias,
    user: { id: "subject-" + id.toString(16).padStart(32, "0") },
  };
}

// The initial callback must match the provider account to the numeric profile.
// Auth.js user.id may be a fresh UUID on each sign-in.
export function githubFixture(account: Provider, profile: Profile | undefined, member: boolean): Principal | null {
  if (member !== true || account.provider !== "github" || account.type !== "oauth" ||
      account.providerAccountId !== String(profile?.id)) return null;
  return profileFixture(profile);
}

// Recheck both the current user's profile and organization membership with
// the same credential on every session read. Never roll the prior subject
// forward on a lookup failure or automatically approve a handle change.
export async function refreshFixture(prior: unknown, access: unknown, lookup: Lookup): Promise<Principal | null> {
  if (!access || typeof access !== "string" || !prior || typeof prior !== "object") return null;
  const expected = prior as Partial<Principal>;
  if (expected.provider !== "github" || expected.isOrgMember !== true) return null;
  try {
    const { profile, membership } = await lookup(access);
    if (membership.state !== "active" || membership.organization?.login !== "sportsdataverse") return null;
    const current = profileFixture(profile);
    return current && current.user.id === expected.user?.id && current.login === expected.login ? current : null;
  } catch {
    return null;
  }
}

// Read the server session again at the offline operator step. An earlier
// snapshot is insufficient. No upsert, rename or implicit actor creation.
export async function enrollFixture(
  resolve: () => Promise<(Principal & { expires: string }) | null>,
  roster: ReviewedFixture,
) {
  const session = await resolve();
  if (
    !session || !(Date.parse(session.expires) > Date.now()) ||
    session.provider !== "github" || session.isOrgMember !== true ||
    session.user.id !== roster.subject || session.login !== roster.login
  ) throw new Error("Unverified bookmark enrollment");
  const admin = localPool("bookmark_trial");
  try {
    const result = await admin.query(
      `INSERT INTO sdv_site.bookmark_owners(subject,login,actor,verified)
       SELECT $1,$2,actor,true FROM sdv_site.members
       WHERE actor=$3 AND NOT erased AND current_database()='sdv_bookmark_trial'
         AND inet_server_addr()='127.0.0.1'::inet FOR UPDATE
       ON CONFLICT DO NOTHING`,
      [roster.subject, roster.login, roster.actor],
    );
    if (result.rowCount !== 1) throw new Error("Unavailable bookmark binding");
  } finally {
    await admin.end();
  }
}

// Bind a disposable Auth.js token to the current reviewed enrollment. The
// generation is server-side and never comes from a form, client or identity
// claim. Idle sessions must also expire after withdrawal and readmission.
export async function checkEnrollment(
  subject: string,
  read: (subject: string) => Promise<unknown>,
  prior: { generation: unknown } | null,
): Promise<string | null> {
  try {
    const current = await read(subject);
    if (typeof current !== "string" || !/^[0-9a-f]{32}$/.test(current)) return null;
    return prior === null || prior.generation === current ? current : null;
  } catch {
    return null;
  }
}
