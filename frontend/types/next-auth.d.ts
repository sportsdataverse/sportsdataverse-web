import "next-auth";
import "next-auth/jwt";

/**
 * Module augmentation so the SportsDataverse org-membership signals we attach
 * in the NextAuth callbacks are visible on `Session` (client + server) and the
 * `JWT` (server only).
 *
 * NOTE: this file lives under `types/` (not the repo root) on purpose — with
 * `baseUrl: "."`, a root file named `next-auth.d.ts` would be resolved as the
 * `next-auth` package itself and the augmentation would silently fail to merge.
 */
declare module "next-auth" {
  interface User {
    /** sdv-db's session version for the account at sign-in (customer sign-ins). */
    sessionVersion?: number;
  }
  interface Session {
    /** GitHub login (handle) of the signed-in user. */
    login?: string;
    /** True when the user is an active member of the sportsdataverse org. */
    isOrgMember?: boolean;
    /** True when the user has a merged PR in the sportsdataverse org. */
    isContributor?: boolean;
    /** Org role, when a member: "admin" | "member". */
    role?: "admin" | "member" | null;
    /** Sign-in provider: "github" (members), or "google" / "password" / "magic-link" (customers). */
    provider?: string;
    /** The Data API account: `gh:<login>` for GitHub, `email:<address>` for every customer sign-in. */
    /** The Data API owner this session names (`gh:` / `email:`). Not vetted here:
     *  sdv-db refuses internal, blocked and unknown owners on every call it acts on. */
    owner?: string;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    login?: string;
    isOrgMember?: boolean;
    isContributor?: boolean;
    role?: "admin" | "member" | null;
    /** GitHub OAuth access token — kept on the JWT only, never on the client session. */
    accessToken?: string;
    /** Set at sign-in; a token without one predates it and is a GitHub token. */
    provider?: string;
    /** `email:<address>` for a customer sign-in; GitHub derives `gh:<login>` in the session callback. */
    owner?: string;
    /** Epoch ms of the last org-membership re-validation (for TTL refresh). */
    membershipCheckedAt?: number;
    /** A customer's: sdv-db's session version at sign-in, and when it was last checked (epoch ms). */
    sessionVersion?: number;
    sessionCheckedAt?: number;
  }
}
