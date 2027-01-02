// Disposable trial only. The HTTP client never supplies a roster or a membership decision.
import { localPool } from "./bookmark-copy.ts";

type Provider = { provider: string; type: string; providerAccountId: string };
type Profile = { id?: unknown; login?: unknown };
type Principal = { provider: "github"; login: string; isOrgMember: true; user: { id: string } };
type ReviewedFixture = { subject: string; login: string; actor: string };

// Use only in a server OAuth callback, after checking org membership with the
// same account. Auth.js user.id may be a fresh UUID on each sign-in.
export function githubFixture(account: Provider, profile: Profile | undefined, member: boolean): Principal | null {
  const id = profile?.id;
  const login = profile?.login;
  if (
    member !== true || account.provider !== "github" || account.type !== "oauth" ||
    typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0 || account.providerAccountId !== String(id) ||
    typeof login !== "string" || !/^source-[0-9a-f]{24}$/.test(login)
  ) return null;
  return {
    provider: "github", isOrgMember: true, login,
    user: { id: "subject-" + id.toString(16).padStart(32, "0") },
  };
}

// Offline operator step. Supply the authenticated session and a separately
// reviewed binding. No upsert, rename, reactivation or implicit actor creation.
export async function enrollFixture(session: Principal & { expires: string }, roster: ReviewedFixture) {
  if (
    !(Date.parse(session.expires) > Date.now()) ||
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
