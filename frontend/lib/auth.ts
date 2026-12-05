import NextAuth, { CredentialsSignin } from "next-auth";
import type { Provider } from "next-auth/providers";
import Credentials from "next-auth/providers/credentials";
import GitHub from "next-auth/providers/github";
import Google from "next-auth/providers/google";
import { authApi, googleEnabled, provedAccount, signupEnabled, signupKnownOff } from "./accountApi.ts";
import { normalizeEmail } from "./accountEmail.ts";
import { sessionFields, stampSignIn } from "./authToken.ts";
import { fetchIsContributor } from "./contributor.ts";
import { clientIp } from "./routeLimit.ts";

/** The GitHub organization whose members may manage package entries. */
export const SDV_ORG = "sportsdataverse";

/**
 * How long a cached org-membership decision stays trusted on the JWT before we
 * re-validate against GitHub. Bounds how long a user who was removed from the
 * org keeps write access (instead of only losing it when the JWT expires).
 */
const MEMBERSHIP_TTL_MS = 30 * 60 * 1000; // 30 minutes

type OrgMembership = { state?: string; role?: string };

/**
 * Determine whether the signed-in user is an active member of the SDV org,
 * using the user's *own* OAuth token (scope `read:org`). This endpoint returns
 * the caller's membership — including private memberships — so no separate
 * server PAT is required.
 *
 * Fails closed: any non-200 / network error yields `{ isMember: false }`.
 */
async function fetchOrgMembership(
  accessToken: string
): Promise<{ isMember: boolean; role: "admin" | "member" | null }> {
  try {
    const res = await fetch(
      `https://api.github.com/user/memberships/orgs/${SDV_ORG}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
        },
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!res.ok) return { isMember: false, role: null };
    const data = (await res.json()) as OrgMembership;
    const isMember = data.state === "active";
    const role =
      data.role === "admin" ? "admin" : data.role === "member" ? "member" : null;
    return { isMember, role: isMember ? role : null };
  } catch {
    return { isMember: false, role: null };
  }
}

/**
 * GitHub login (handle) for the current access token. The provider only sends
 * `profile` on the initial sign-in leg, so a session that predates this field
 * — or otherwise never captured it — has no way to backfill it from `profile`
 * on a later request. Refetched on the same TTL as org membership so it
 * self-heals within `MEMBERSHIP_TTL_MS` instead of requiring a fresh sign-in.
 */
async function fetchLogin(accessToken: string): Promise<string | undefined> {
  try {
    const res = await fetch("https://api.github.com/user", {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return undefined;
    const data = (await res.json()) as { login?: unknown };
    return typeof data.login === "string" ? data.login : undefined;
  } catch {
    return undefined;
  }
}

/** A sign-in error whose `code` the sign-in page can show; never says whether an account exists. */
class SignInProblem extends CredentialsSignin {
  constructor(code: "rate_limited" | "unavailable") {
    super();
    this.code = code;
  }
}

/**
 * Customer sign-in (Google, email magic link, email + password), registered
 * only while `signupEnabled()` (lib/accountApi.ts). Every one of them
 * signs in the `email:` owner sdv-db uses, never a GitHub identity, so none of
 * them can carry a login, org membership or contributor flag (the jwt callback
 * sets those for GitHub only), and every member gate keys on those.
 */
function customerProviders(): Provider[] {
  const providers: Provider[] = [
    Credentials({
      id: "password",
      name: "Email and password",
      credentials: { email: {}, password: {} },
      async authorize(c, request) {
        const email = normalizeEmail(c?.email);
        const password = typeof c?.password === "string" ? c.password : "";
        if (!email || !password || password.length > 1024) return null;
        let res: Response;
        try {
          res = await authApi({ path: "/v1/auth/login", body: { email, password }, clientIp: clientIp(request) });
        } catch {
          throw new SignInProblem("unavailable");
        }
        if (res.status === 429) throw new SignInProblem("rate_limited");
        if (res.status === 401) return null;
        if (!res.ok) throw new SignInProblem("unavailable");
        const body = (await res.json().catch(() => null)) as { owner?: unknown; email?: unknown } | null;
        if (typeof body?.owner !== "string" || !body.owner.startsWith("email:") || typeof body.email !== "string") {
          throw new SignInProblem("unavailable");
        }
        return { id: body.owner, email: body.email };
      },
    }),
    Credentials({
      id: "magic-link",
      name: "Email link",
      credentials: { token: {} },
      async authorize(c) {
        const token = c?.token;
        if (typeof token !== "string" || token.length < 10 || token.length > 200) return null;
        // sdv-db spends the link it mailed and names the owner (making the account on first use)
        const got = await provedAccount({ magic_token: token });
        if (got === "refused") return null;
        if (typeof got === "string") throw new SignInProblem(got);
        return { id: got.owner, email: got.email };
      },
    }),
  ];
  if (googleEnabled() && process.env.GOOGLE_ID && process.env.GOOGLE_SECRET) {
    providers.push(Google({ clientId: process.env.GOOGLE_ID, clientSecret: process.env.GOOGLE_SECRET }));
  }
  return providers;
}

// A function, not an object: Auth.js calls it on every request, so the customer
// providers follow signupEnabled() when the Data API switch flips, no redeploy.
export const { handlers, auth, signIn, signOut } = NextAuth(() => {
  const customers = signupEnabled();
  return {
    secret: process.env.NEXTAUTH_SECRET,
    trustHost: true,
    providers: [
      GitHub({
        clientId: process.env.GITHUB_ID ?? "",
        clientSecret: process.env.GITHUB_SECRET ?? "",
        // `read:org` lets us read the caller's org membership; `read:user`
        // gives us the profile (login).
        authorization: { params: { scope: "read:user read:org" } },
      }),
      ...(customers ? customerProviders() : []),
    ],
    // the default pages stay while customer accounts are off (GitHub-only sign-in)
    ...(customers ? { pages: { signIn: "/signin", error: "/signin" } } : {}),
    session: { strategy: "jwt" },
    callbacks: {
      async signIn({ account }) {
        if (account?.provider !== "google") return true;
        // sdv-db checks Google's ID token itself (signature, audience, a verified
        // address Google vouches for) and names the owner; the profile is not trusted
        if (typeof account.id_token !== "string") return false;
        const got = await provedAccount({ google_id_token: account.id_token });
        if (got === "refused") return false;
        if (typeof got === "string") return `/signin?error=${got}`;
        // the jwt callback gets this same account object (lib/authToken.ts stampSignIn)
        (account as { sdvOwner?: string }).sdvOwner = got.owner;
        return true;
      },
      async jwt({ token, account, profile, user }) {
        // a customer's token never reaches the GitHub membership path below
        // customer accounts switched off: a customer's session ends at its next request (only on a known off, never while the API is unreachable)
        if (stampSignIn(token, account, user)) return customers || !signupKnownOff() ? token : null;
        // `account` is only present on the initial sign-in, when the freshly
        // issued access token is available — capture it (and the login) then.
        if (account?.access_token) {
          token.accessToken = account.access_token;
          const login = (profile as { login?: string } | null)?.login;
          if (login) token.login = login;
        }
        // Resolve membership on sign-in and re-validate periodically thereafter,
        // so revoking a user's org membership revokes their write access within
        // MEMBERSHIP_TTL_MS rather than only at JWT expiry.
        const isInitialSignIn = Boolean(account?.access_token);
        const isStale =
          typeof token.membershipCheckedAt !== "number" ||
          Date.now() - token.membershipCheckedAt > MEMBERSHIP_TTL_MS;
        if (token.accessToken && (isInitialSignIn || isStale)) {
          const { isMember, role } = await fetchOrgMembership(token.accessToken);
          token.isOrgMember = isMember;
          token.role = role;
          token.isContributor = isMember || (await fetchIsContributor(token.accessToken));
          // backfill only: a token that already has a login (the normal case,
          // captured once at sign-in and carried forward on every request) never
          // pays for this extra call
          if (!token.login) token.login = await fetchLogin(token.accessToken);
          token.membershipCheckedAt = Date.now();
        }
        return token;
      },
      async session({ session, token }) {
        Object.assign(session, sessionFields(token));
        // Deliberately NOT exposing token.accessToken to the client session.
        return session;
      },
    },
  };
});
