import { emailOwner, normalizeEmail } from "./accountEmail.ts";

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
 * is a GitHub one.
 */
export function stampSignIn(
  token: AuthToken,
  account: { provider: string } | null | undefined,
  user: { id?: string; email?: string | null } | null | undefined
): boolean {
  if (account && account.provider !== "github") {
    token.provider = account.provider;
    const email = normalizeEmail(user?.email);
    token.owner = account.provider === "google" ? (email ? emailOwner(email) : undefined) : user?.id;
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

const GMAIL = new Set(["gmail.com", "googlemail.com"]);

/**
 * Whether a Google profile proves the address. `email_verified` alone only
 * says Google checked it once, at account creation, so a non-Gmail address
 * counts only when the Workspace domain (`hd`) is the address's own: someone
 * who has left a company keeps a personal Google account on its address, not
 * a seat in its Workspace.
 */
export function googleEmailTrusted(profile: { email?: unknown; email_verified?: unknown; hd?: unknown } | null | undefined): boolean {
  if (profile?.email_verified !== true) return false;
  const email = normalizeEmail(profile.email);
  if (!email) return false;
  const domain = email.slice(email.lastIndexOf("@") + 1);
  return GMAIL.has(domain) || (typeof profile.hd === "string" && profile.hd.toLowerCase() === domain);
}
