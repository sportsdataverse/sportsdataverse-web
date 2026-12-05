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
};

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
  account: { provider: string; sdvOwner?: unknown; sdvEmail?: unknown } | null | undefined,
  user: { id?: string; email?: string | null } | null | undefined
): boolean {
  if (account && account.provider !== "github") {
    token.provider = account.provider;
    if (account.provider !== "google") {
      token.owner = user?.id;
    } else {
      token.owner = typeof account.sdvOwner === "string" && account.sdvOwner.startsWith("email:") ? account.sdvOwner : undefined;
      // the address sdv-db proved (no +tag), not Google's display form
      if (token.owner && typeof account.sdvEmail === "string") token.email = account.sdvEmail;
    }
    return true;
  }
  if (account) token.provider = "github";
  return Boolean(token.provider && token.provider !== "github");
}

type Proved = { owner: string; email: string } | "refused" | "rate_limited" | "unavailable";

/**
 * The signIn callback for Google (lib/auth.ts): sdv-db checks the ID token
 * itself (signature, audience, an address Google vouches for) and names the
 * owner (`prove` is accountApi's `provedAccount`). On success the owner and
 * address go on `account`, which @auth/core passes on to the jwt callback as
 * the same object, for `stampSignIn`. Returns what Auth.js takes from signIn:
 * true, false (AccessDenied), or a page to send the visitor to.
 */
export async function googleSignIn(
  account: { id_token?: unknown; sdvOwner?: string; sdvEmail?: string },
  prove: (proof: { google_id_token: string }) => Promise<Proved>
): Promise<boolean | string> {
  if (typeof account.id_token !== "string") return false;
  const got = await prove({ google_id_token: account.id_token });
  if (got === "refused") return false;
  if (typeof got === "string") return `/signin?error=${got}`;
  account.sdvOwner = got.owner;
  account.sdvEmail = got.email;
  return true;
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
