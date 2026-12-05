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
  login?: string;
  isOrgMember?: boolean;
  isContributor?: boolean;
  role?: "admin" | "member" | null;
};

/**
 * Stamp the token on a fresh sign-in (`account` set) and say whether it is a
 * customer's. The jwt callback returns at once when it is, so the GitHub
 * membership path never runs for one. A token from before `provider` existed
 * is a GitHub one. A Google owner is the one sdv-db named after checking the ID
 * token (`account.sdvOwner`, set by the signIn callback in lib/auth.ts), never
 * the profile's address.
 */
export function stampSignIn(
  token: AuthToken,
  account: { provider: string; sdvOwner?: unknown } | null | undefined,
  user: { id?: string; email?: string | null } | null | undefined
): boolean {
  if (account && account.provider !== "github") {
    token.provider = account.provider;
    if (account.provider !== "google") token.owner = user?.id;
    else token.owner = typeof account.sdvOwner === "string" && account.sdvOwner.startsWith("email:") ? account.sdvOwner : undefined;
    return true;
  }
  if (account) token.provider = "github";
  return Boolean(token.provider && token.provider !== "github");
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
