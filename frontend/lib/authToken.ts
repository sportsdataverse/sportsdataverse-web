/**
 * The rule that keeps customers out of member powers, kept apart from
 * next-auth so it can be unit tested (test/authToken.test.ts).
 *
 * A customer (Google, email link, email + password) token carries `provider`
 * and an `email:` owner and never a GitHub `login`, `isOrgMember`, `role` or
 * `isContributor`; every member and admin gate keys on those.
 */
export type AuthToken = {
  provider?: string;
  owner?: string;
  /** Shown as the session's address; for Google, the one sdv-db named. */
  email?: string | null;
  login?: string;
  isOrgMember?: boolean;
  isContributor?: boolean;
  role?: "admin" | "member" | null;
  /** sdv-db's session version for the account at sign-in (customers only) */
  sessionVersion?: number;
  /** when the jwt callback last asked sdv-db for it (epoch ms) */
  sessionCheckedAt?: number;
  /** when sdv-db last answered it (epoch ms): "unknown" answers keep the session only for SESSION_GRACE_MS after */
  sessionConfirmedAt?: number;
  /** set once sdv-db answered a version: a later "absent" (404) is then a rollback or a misconfiguration, not an old sdv-db */
  sessionVersioned?: boolean;
};

/** How often a customer's session is checked against sdv-db's session version. */
export const SESSION_CHECK_MS = 60_000;
/** How long a session outlives sdv-db answering "unknown" (down, slow, refusing): then it ends. */
export const SESSION_GRACE_MS = 15 * 60_000;

const asVersion = (v: unknown) => (typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : 0);

/**
 * Stamp the token on a fresh sign-in (`account` set) and say whether it is a
 * customer's. The jwt callback returns at once when it is, so the GitHub
 * membership path never runs for one. A token from before `provider` existed
 * is a GitHub one. A Google owner and address are the ones sdv-db named after
 * checking the ID token (`account.sdvOwner` / `sdvEmail`, set by `googleSignIn`),
 * never the profile's.
 */
export function stampSignIn(
  token: AuthToken,
  account: { provider: string; sdvOwner?: unknown; sdvEmail?: unknown; sdvSessionVersion?: unknown } | null | undefined,
  user: { id?: string; email?: string | null; sessionVersion?: unknown } | null | undefined,
  now: number = Date.now()
): boolean {
  if (account && account.provider !== "github") {
    token.provider = account.provider;
    let version: unknown;
    if (account.provider !== "google") {
      token.owner = user?.id;
      version = user?.sessionVersion;
    } else {
      token.owner = typeof account.sdvOwner === "string" && account.sdvOwner.startsWith("email:") ? account.sdvOwner : undefined;
      // the address as sdv-db stores it, not Google's display form
      if (token.owner && typeof account.sdvEmail === "string") token.email = account.sdvEmail;
      version = account.sdvSessionVersion;
    }
    token.sessionVersion = asVersion(version);
    // sdv-db named a version at sign-in: a later 404 from the check is then not an old sdv-db
    token.sessionVersioned = asVersion(version) === version;
    token.sessionCheckedAt = token.sessionConfirmedAt = now; // sdv-db just answered the version
    return true;
  }
  if (account) token.provider = "github";
  return Boolean(token.provider && token.provider !== "github");
}

type Proved = { owner: string; email: string; sessionVersion?: number } | "refused" | "rate_limited" | "unavailable";

/**
 * The signIn callback for Google (lib/auth.ts): sdv-db checks the ID token
 * itself (signature, audience, an address Google vouches for) and names the
 * owner (`prove` is accountApi's `provedAccount`). On success the owner and
 * address go on `account`, which @auth/core passes on to the jwt callback as
 * the same object, for `stampSignIn`. Returns what Auth.js takes from signIn:
 * true, false (AccessDenied), or a page to send the visitor to.
 */
export async function googleSignIn(
  account: { id_token?: unknown; sdvOwner?: string; sdvEmail?: string; sdvSessionVersion?: number },
  prove: (proof: { google_id_token: string }) => Promise<Proved>
): Promise<boolean | string> {
  if (typeof account.id_token !== "string") return false;
  const got = await prove({ google_id_token: account.id_token });
  if (got === "refused") return false;
  if (typeof got === "string") return `/signin?error=${got}`;
  account.sdvOwner = got.owner;
  account.sdvEmail = got.email;
  account.sdvSessionVersion = got.sessionVersion;
  return true;
}

/**
 * The magic-link Credentials `authorize` (lib/auth.ts): sdv-db spends the link
 * it mailed and names the owner, making the account on first use. A user, null
 * (Auth.js: wrong credentials), or a code the caller throws as a SignInProblem
 * (a CredentialsSignin, which this module cannot import: no next-auth here).
 */
export async function magicSignIn(
  token: unknown,
  prove: (proof: { magic_token: string }) => Promise<Proved>
): Promise<{ id: string; email: string; sessionVersion?: number } | null | "rate_limited" | "unavailable"> {
  if (typeof token !== "string" || token.length < 10 || token.length > 200) return null;
  const got = await prove({ magic_token: token });
  if (got === "refused") return null;
  if (typeof got === "string") return got;
  return { id: got.owner, email: got.email, sessionVersion: got.sessionVersion };
}

/**
 * Whether a customer's session is still good. Asks sdv-db at most once per
 * SESSION_CHECK_MS (`read`: lib/accountApi.ts `currentSessionVersion`):
 * - a version past the one stamped at sign-in ends it (sign out everywhere, a password
 *   change or reset), and so does "gone" (the account was deleted);
 * - "absent" (an sdv-db without the check, or signup off) keeps it, until a token
 *   has seen a version: after that a 404 counts as "unknown" (a rollback must not
 *   quietly undo a revoke);
 * - "unknown" keeps it only until SESSION_GRACE_MS after sdv-db last answered, so
 *   an outage, or anything that makes the check fail, cannot keep a revoked session
 *   alive. A token with no answer on record has no grace.
 * A token from before versions existed counts as version 0, so any later bump ends it.
 * The answer times live in the cookie, which only /api/auth/session and route
 * handlers rewrite: the SessionProvider polls the first every 5 minutes
 * (app/providers.tsx), so an open tab keeps its grace current. A server
 * component's auth() past the period asks again (one indexed read, 3 s timeout).
 */
export async function sessionCurrent(
  token: AuthToken,
  read: () => Promise<number | "gone" | "absent" | "unknown">,
  now: number = Date.now()
): Promise<boolean> {
  const since = now - (token.sessionCheckedAt ?? -Infinity);
  // asked lately: no need to ask again, but an "unknown" streak still runs out at the grace's end
  if (since >= 0 && since < SESSION_CHECK_MS) return now - Math.min(token.sessionConfirmedAt ?? -Infinity, now) < SESSION_GRACE_MS;
  let got = await read().catch(() => "unknown" as const);
  token.sessionCheckedAt = now;
  if (got === "gone") return false;
  if (got === "absent" && token.sessionVersioned) {
    console.warn("session version check answered 404 after it had answered a version");
    got = "unknown";
  }
  if (got === "unknown") {
    // a clock that went back counts the grace from now; no answer on record, none
    const confirmed = Math.min(token.sessionConfirmedAt ?? -Infinity, now);
    return now - confirmed < SESSION_GRACE_MS;
  }
  token.sessionConfirmedAt = now;
  if (got === "absent") return true;
  token.sessionVersioned = true;
  return got <= asVersion(token.sessionVersion);
}

/** The jwt callback's decision for a customer token: a fresh sign-in (`account` set) just stamped the version. */
export async function customerSessionGood(
  token: AuthToken,
  account: unknown,
  read: () => Promise<number | "gone" | "absent" | "unknown">,
  now: number = Date.now()
): Promise<boolean> {
  return Boolean(account) || sessionCurrent(token, read, now);
}

/**
 * Whether the jwt callback keeps a customer token: it must carry an owner (a
 * Google sign-in whose sdv-db owner never arrived has none, and would only
 * bounce between /account and /signin), and accounts must not be known off.
 */
export function keepCustomer(token: AuthToken, accountsOn: boolean): boolean {
  return typeof token.owner === "string" && token.owner.startsWith("email:") && accountsOn;
}

/** The session's auth fields. A customer's never carry member fields, whatever the token holds. */
export function sessionFields(token: AuthToken) {
  const provider = token.provider ?? "github";
  if (provider !== "github") {
    return { provider, owner: token.owner, login: undefined, isOrgMember: false, isContributor: false, role: null };
  }
  const login = token.login;
  return {
    provider,
    // sdv-db stores GitHub owners lowercased (logins are case-insensitive)
    owner: login ? `gh:${login.toLowerCase()}` : undefined,
    login,
    isOrgMember: token.isOrgMember ?? false,
    isContributor: token.isContributor ?? false,
    role: token.role ?? null,
  };
}
