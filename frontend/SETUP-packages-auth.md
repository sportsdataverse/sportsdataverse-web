# Package self-service — setup

This feature lets members of the **`sportsdataverse`** GitHub organization add
and edit the package entries shown on `/packages`, via a protected on-site form
at **`/packages/manage`**. Authentication is GitHub OAuth (NextAuth); the trust
boundary is org membership — any active org member can add/edit/delete entries.

## How it works

- `app/api/auth/[...nextauth]/route.ts` and `lib/auth.ts` handle GitHub login.
  The user's `read:org` token checks active membership on sign-in. The JWT
  caches the decision for up to 30 minutes.
- `app/api/packages/route.ts` serves the public list. Writes require an
  org-member session via `auth()`. The server validates input with
  `lib/packageSchema.ts` and stamps editor metadata. Public reads omit
  editor identities, submitter IDs and tier requests.
- `app/(site)/packages/manage/page.tsx` gates the CMS and reads the full records.
- `app/(site)/packages/page.tsx` renders on each request. The directory
  and API use the same visibility filter, projection and read deadline.

## One-time setup

### 1. Register a GitHub OAuth App

<https://github.com/settings/developers> → **New OAuth App**

| Field | Value |
| --- | --- |
| Application name | SportsDataverse.org |
| Homepage URL | `https://sportsdataverse.org` |
| Authorization callback URL | `https://sportsdataverse.org/api/auth/callback/github` |

GitHub accepts a `redirect_uri` on a subdomain of the registered callback, so the
`www` callback that `NEXTAUTH_URL` produces works without registering it separately.

Add a second callback (or a second dev OAuth app) for local work:
`http://localhost:3000/api/auth/callback/github`.

Copy the **Client ID** and a generated **Client secret**.

> The requested scope (`read:user read:org`) is set in code; `read:org` is what
> lets us read the caller's org membership, including private memberships.

### 2. Set environment variables

Local (`.env.local`) and on Vercel:

```
GITHUB_ID=<oauth client id>
GITHUB_SECRET=<oauth client secret>
NEXTAUTH_SECRET=<openssl rand -base64 32>
NEXTAUTH_URL=https://www.sportsdataverse.org   # http://localhost:3000 locally
```

`NEXTAUTH_URL` must be the origin the site is served from (`www`). next-auth's
built-in sign-in and sign-out forms post to it, and the CSP's `form-action 'self'`
(`lib/csp.ts`) blocks a post to any other host, including the apex. `AUTH_URL`,
if set, takes precedence over `NEXTAUTH_URL` and must follow the same rule.

Customer sign-in with Google (`GOOGLE_ID` / `GOOGLE_SECRET`, used while customer
accounts are on and `GET /v1/auth/status` says `google_enabled`) needs its redirect URI registered exactly, because Google
does not match subdomains the way GitHub does:
`https://www.sportsdataverse.org/api/auth/callback/google`.
sdv-db checks Google's ID token itself and names the owner (sdv-db#330), so its
`SDV_API_GOOGLE_CLIENT_ID` must be the same client id as `GOOGLE_ID`; while it is unset,
`google_enabled` is false and the site hides Google.

**Preview before launch.** While `SDV_API_SIGNUP_ENABLED` is off, sdv-db's preview list
(`SDV_API_SIGNUP_ALLOWLIST`, sdv-db docs/api-tiers.md) lets listed addresses sign up and
sign in on one preview branch only. A preview build (`VERCEL_ENV=preview`) that has the
proxy key sends it with `GET /v1/auth/status`, and sdv-db answers it on. Production sends
no key, so it still sees accounts off. Setup:

- Make a `preview` Git branch.
- In Vercel, add the domain `preview.sportsdataverse.org` and assign it to that branch
  (Domains, Git branch). A hand-set alias goes stale on the next push.
- Set these on Vercel, scoped to Preview, branch `preview` only. The proxy key acts for
  any owner, so it must not reach every branch's build:
  - `NEXTAUTH_URL=https://preview.sportsdataverse.org`;
  - `SDV_API_AUTH_PROXY_KEY`, the same value as production;
  - `GOOGLE_ID` / `GOOGLE_SECRET`;
  - `NEXTAUTH_SECRET`, different from production's, so a preview session never opens
    on the live site.

  Do not set `SDV_SIGNUP_ENABLED=0` there.
- Register `https://preview.sportsdataverse.org/api/auth/callback/google` as a Google
  redirect URI.
- On sdv-db, set the env that sdv-db's docs/api-tiers.md lists under "Preview list",
  including `SDV_API_PREVIEW_LINK_BASE=https://preview.sportsdataverse.org`, so email
  links open the preview.

Checkout answers 403 (`checkout_not_open`) for customer (`email:`) accounts until sdv-db
sets `SDV_API_PREVIEW_CHECKOUT_ENABLED=1`, because Stripe is live. An unlisted address
gets the status a listed one would: 202 with no mail, or a failed sign-in. Other
branches' builds, without the key, see accounts off. Testers sign in at
`preview.sportsdataverse.org` itself. A deployment's own `*.vercel.app` URL starts
Google sign-in on a host whose PKCE cookie the alias's callback cannot read, so it fails.

Customer accounts (Google, email link, email + password, /account, checkout) follow
one switch, the Data API's `SDV_API_SIGNUP_ENABLED=1`: the site reads it from
`GET /v1/auth/status` (`{"signup_enabled": true}`) at server start and then at most a
minute old (`signupEnabled()` in `lib/accountApi.ts`). A `false` or a 4xx reads as off;
no answer (5xx, timeout) keeps the last one, and is off on a cold start. The status call
has a 3 s timeout, so an API that hangs delays a cold start by up to 3 s.
`SDV_SIGNUP_ENABLED=0` on Vercel forces accounts off whatever the API says and skips
the status call; any other value does nothing. Customer sessions end only on a known
off (forced, or the API said so), never while the API is unreachable. Dynamic pages
follow a flip within about a minute; statically built pages (the feedback button on
`/` and the blog) keep the value they were built with until the next deploy, and `/privacy`
can serve the old text for a view or two, so redeploy once after flipping, before
checkout opens. The route must exist in sdv-db before this code ships: until then
sdv-db's catch-all answers 401, and every 401 counts toward its per-IP failed-auth
budget (`SDV_API_AUTH_FAIL_MAX`), which Vercel's other bearer calls share.

`MONGODB_URI`, `DB_NAME`, `DEV_URL`, `PROD_URL` are unchanged. The legacy
`PACKAGES_SECRET` is no longer used and can be removed.

### 3. (Optional) backfill metadata

Existing `packages` documents predate the `createdBy/updatedBy/*At` fields.
Nothing breaks without them; they'll be populated the first time an entry is
edited through the UI.

## Notes / future work

- **Private vs. public membership:** members whose org membership is set to
  "private" are still recognized (the membership endpoint is called with the
  user's own token). If a member is denied, confirm their membership `state` is
  `active` (not `pending`).
- **Moderation:** entries publish immediately (org members are trusted). The
  `published` flag still exists, so an admin-only review queue can be layered on
  later without a schema change.
- **Auto-derive:** a future sync job could pre-fill versions / stars / downloads
  from the r-universe / PyPI / npm APIs so manual edits are rarely needed.
