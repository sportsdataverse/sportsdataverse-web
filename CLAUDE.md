# CLAUDE.md — sdv-web

The SportsDataverse organization website (`sportsdataverse.org`) — the marketing/landing
hub: home, blog (MDX), packages/projects directories, stats. Sibling to the docs sites
it links out to (`js.sportsdataverse.org` Docusaurus, the Python Docusaurus site, and the
per-package R pkgdown sites) — this repo is the org front door, NOT a docs site.

## Architecture

- **Framework:** Next.js 16 **App Router** (`app/` route groups `(site)` + `(platform)`; `components.json` `rsc: true`),
  React 19, TypeScript 5.7, **Tailwind 4** (CSS-first tokens in `frontend/styles/globals.css`) + shadcn/ui
  (style `new-york`, lucide icons). Auth.js v5. Design system: see root `DESIGN.md` / `PRODUCT.md`.
- **The app lives in `frontend/`, NOT the repo root.** Run all node commands from `frontend/`.
  Repo root holds only the Python data-fetcher (code in `python/`, its `pyproject.toml` + `uv.lock` at the root) + workflows.
- **Content:** MDX rendered via `next-mdx-remote` + `gray-matter` + rehype (slug, autolink,
  pretty-code/shiki). `frontend/posts/*.mdx` = blog, `frontend/snippets/*.mdx` = code snippets,
  `frontend/static_pages/*.mdx` = about/privacy. `frontend/content/*.ts` = typed site data
  (meta, social, support, Framer Motion variants). `frontend/data/*.json` = seed projects/users.
- **Backends:** Supabase (`views` table + `views_sum()` RPC — page-view counter;
  schema in `frontend/supabase/schema.sql`) and **MongoDB** (`MONGODB_URI` + `DB_NAME` —
  packages/projects/people/rate_limits, NOT Supabase). Newsletter sender is **Resend**
  (`RESEND_API_KEY`, `lib/newsletter.ts`); the subscriber list of record is Mongo `people`.
  Analytics is **Plausible** (`next-plausible`), not GA. Auth via Auth.js v5 (GitHub OAuth, org-membership JWT). API route handlers in `frontend/app/api/`.
- **Community:** `/join`, `/survey`, `/join/confirmed`; `POST /api/join`, `POST /api/survey`, `GET /api/join/confirm`; review queue at `/platform/people` — **any org member**, because vouching is what the invite-only server is for; it deliberately does NOT live under `/platform/admin`, whose layout gates Keys/Errors/Traffic on the `admin` role — with `GET /api/platform/people` (`?view=queue|unsynced|all` — for a non-admin, `all` is narrowed server-side (`peopleViewFilter`, `lib/peopleRow.ts`) to people who asked for Discord; only an org admin gets every name and email), `GET /api/platform/people/population` (counts-only aggregate for the Population tab), and `POST /api/platform/people/[id]/[action]` (`action` = `approve|decline|requeue|resend|retry-sync|delete`; every action is member-level except `delete`, which is irreversible and stays admin-only). Sticker requests are admin-only from the start, not just on delete: `/platform/admin/stickers`, `GET /api/platform/admin/stickers`, and `POST /api/platform/admin/stickers/[id]/[action]` (`ship|cancel`) all sit behind the same `admin` role gate as Keys/Errors/Traffic — see `frontend/lib/stickers.ts`. Questions are data in `frontend/content/survey.ts`; engine + handlers in `frontend/lib/{survey,join,review,discord}.ts`. `/survey` is identified (name + email) since 2026-09-25; every questionnaire submission appends a `responses` document (`lib/responses.ts`) and `people` holds the latest identity (`lib/identity.ts`). The admin Community browser is a further-gated tool, separate from the review queue: `/platform/admin/community` (filter/search/aggregate/cross-tab over every person) and `/platform/admin/community/[id]` (one person's identity and full `responses` history, plus the do-not-contact toggle), backed by `GET /api/platform/admin/community`, `GET /api/platform/admin/community/[id]`, `POST /api/platform/admin/community/[id]/do-not-contact`, and `GET /api/platform/admin/community/export` (CSV) — every one of those four routes requires the `admin` role (`lib/community.ts`, `lib/communityData.ts`). See `frontend/SETUP-community.md`.
- **Package visibility:** in the `packages` collection, `published: false` is not a hide flag — every legacy package carries it and is public. A package is publicly visible when it has no `submittedBy`, or when `published === true` (`lib/packageVisibility.ts`'s `PUBLIC_PACKAGE_FILTER`/`isPubliclyVisible`). Any new public reader of `packages` must filter with it — a bare `find({})` publishes a stranger's unapproved submission — and `test/packageVisibilityReaders.test.ts` checks this for every reader except the member CMS at `/packages/manage`. It is part of `npm run test:lib`, which the `lib` job in `.github/workflows/unit-tests.yml` runs on every pull request — its own workflow with no paths filter, so it can be a required check.
- **Platform page reads:** the `/platform` layout's sign-in gate hides a page, it does not stop it: App Router renders layout and page in parallel and ships the page's output in the RSC payload, which leaked the DB inventory, Data API schemas and release listing to signed-out visitors until 2026-09-29. So in every server file under `app/(platform)` (pages, layouts, `generateMetadata`, a child component in the same file) every async function starts with the guard from `lib/platform/auth.ts`, before any read, and returns `null` (or another constant, e.g. a generic title) without a member. The guard is `requireOrgMember()`, or `requireOrgAdmin()` (member and `role === "admin"`) under `/platform/admin`. Both are React `cache()`d with the session (`platformSession`), so layout, page and metadata share one `auth()` per request; call them, not `auth()`, in platform server code. `generateMetadata` may skip the guard only if it awaits nothing but its own `params`/`searchParams` (link unfurls are always signed out, so a data-read title reaches them); one that reads data is guarded and returns a generic title signed out, as `runs/[id]` does. A sync page has no guard, so it may only return constant JSX. `test/platformPageGuard.test.ts` (in `test:lib`) checks all of this on the TypeScript AST, so comments, inverted checks and shadowed names don't fool it. It stops at the file boundary: don't render an async server component from a platform page, and guard it the same way if you must.
- **Sticker address visibility:** a postal address is read only by `listOpenStickerRequests` (`frontend/lib/stickers.ts`), whose only caller is the admin sticker route — never add another reader, and never put an address on `people`.
- **Identity visibility:** a person's location, answers and `responses` are never shown to non-admin members. The member review queue (`lib/peopleRow.ts`) shows affiliations and socials only for people awaiting a Discord decision, labeled self-reported — keep it that way. Full per-person browsing (every name and email, in every status) is admin-only: a non-admin's People-tab "All" view (`peopleViewFilter`) is narrowed to Discord requesters (`wants.discord: true`) so a survey-only or newsletter-only respondent is never listed there; Queue and Unsynced are unaffected, since the actions on those views already require the same `wants.discord`/newsletter gate. A person's full record (location, answers, `responses` history) is read for display only through `lib/communityData.ts`, and only from the admin Community routes under `app/api/platform/admin/community/**` — `test/personDataReaders.test.ts` is a source scan that fails if that module is imported anywhere else, if the `responses` collection name is named outside it and `lib/responses.ts`, or if a community admin route is missing `requireAdminApp`. Its CSV export (`lib/communityData.ts`'s `exportable`/`toCsv`) skips anyone marked do-not-contact, anyone with no email on file, anyone who hasn't made an identified `/join` or `/survey` submission since the contact notice was added (a footer-only newsletter signup, or a `/join` from before that date, gave no such consent), anyone who has unsubscribed from the newsletter, and reserved test addresses, and every export — and every do-not-contact change, on or off — is recorded in the `admin_audit` collection.
- **Population tab privacy:** never add a cross-tab (e.g. role × sport) or a free-text breakdown to `/platform/people`'s Population tab. It shows single-variable counts of closed-list, low-sensitivity answers, and those are not anonymous: the queue shows no answers, but a member comparing totals before and after one new joiner can read off that person's answers — a risk accepted for these counts. A cross-tab or a free-text breakdown would make that far worse.
- **Data pipeline:** `python/data_fetcher.py` (uv-managed) pulls GitHub/package stats; the
  `cron.yml` is **manual-only** (`workflow_dispatch`); it has never committed anything, because
  the fetcher writes `python/data/tmp/`, `python/data/output/` and `frontend/data/*.json`, which the repo does not track (`.gitignore`).

## Commands

All from `frontend/` (uses npm + `legacy-peer-deps`; README mentions yarn but the lockfile is `package-lock.json`):

```sh
cd frontend
npm install            # .npmrc forces legacy-peer-deps (React 19 peer ranges)
npm run dev            # next dev (localhost:3000)
npm run build          # next build
npm run start          # next start (serve the production build)
npm run lint           # eslint .  (flat config: eslint.config.mjs)
npm run tsc            # tsc --noEmit
npm run test:lib       # node --test over test/*.test.ts (lib/ logic, no DB needed)
```

Python data-fetcher (code in `python/`; `pyproject.toml` and `uv.lock` are at the repo root, and uv finds them from `python/`; requires uv 0.4+):

```sh
cd python
uv sync
uv run python data_fetcher.py      # needs TOKEN (GitHub token)
uv lock --upgrade && uv sync       # bump deps
```

## Conventions

- **Never add AI co-author trailers to commits** (no `Co-Authored-By` referencing Claude/Copilot/etc.).
- Path aliases (`tsconfig.json` + `components.json`): `@components`, `@lib`, `@lib/utils`,
  `@components/ui`, `@hooks`. Add shadcn components with `npx shadcn@latest add ...` from `frontend/`.
- Next config (`frontend/next.config.ts`): remote images use `images.remotePatterns`
  (Next 16 dropped `domains`); allowed hosts are githubusercontent/cloudinary/imgur only —
  add new image hosts there. `typescript.ignoreBuildErrors: false` (build fails on type errors).
- `.env.local` (template `frontend/.env.example`) is required to run — keys span Supabase,
  MongoDB, NextAuth/GitHub, Resend, Google Analytics, EmailJS, `REVALIDATE_SECRET`.

## Gotchas

- **`legacy-peer-deps=true` (`.npmrc`) is load-bearing** — React 19 trips peer-range checks
  on several deps; a plain `npm install` without it can fail. Don't remove it.
- **The fetcher's deps live in the repo-root `pyproject.toml` + `uv.lock`**; `cron.yml` installs them with
  `uv sync --frozen`, so edit `pyproject.toml` and re-lock (`uv lock`). There is no `requirements.txt` to keep in sync.
- **The `with-data` round-trip is retired.** `auto-merge.yml` (main → with-data) and
  `merge-to-main.yml` (with-data → main) are gone. The branch still exists but is no longer
  synced and holds no data — don't develop on it, and don't restore the round-trip without
  first making the fetcher write to tracked paths.
- **Turbopack root is pinned** in `next.config.ts` (`turbopack.root`) so a stray lockfile in the
  home dir isn't mis-detected as the workspace root — keep it when editing config.
- Two backends, easy to confuse: **views = Supabase, packages/projects = MongoDB.**
- **Mongo `people` is written before any outbound Resend/Discord call, never after** (`lib/join.ts`,
  `lib/review.ts`). The person's record is saved first and the email/invite send is best-effort
  around it, so a failed Resend or Discord call still looks like a success from outside — the
  request/route returns normally, and the only trace is a `log()` line and, for Discord, the
  person landing back in the review queue rather than a thrown error. Check the person's stored
  state (`newsletter`, `discord`, `status`), not just "did the handler return 200," when
  debugging a report that a signup or invite "didn't happen."
  **`/join`'s Resend calls (the single opt-in contact create/refresh, the double opt-in
  confirmation email, the Discord invite email, and the sticker got-it email) now run after the
  response via Next's `after()`** (`JoinDeps.defer`, wired in `app/api/join/route.ts`), so the
  route doesn't even await them — the person is already saved and the reply already sent before
  any of them fire. That includes `syncContact`'s single opt-in path: `newsletter.resendContactId`
  now lands strictly AFTER the reply, so a person can briefly show as unsynced in the People tab
  right after signing up — that is expected, not a bug, and resolves itself once the deferred
  task runs. A failure shows up only in the log, never in the reply or its timing; don't try to
  reproduce a "didn't send" report by watching the request, watch the logs instead.
- **`RESEND_FROM` gates two independent things**, not one: double opt-in for the newsletter
  (`lib/join.ts` `beginOptIn`) and whether a minted Discord invite is emailed at all
  (`lib/join.ts` `admitOrQueue`, `lib/review.ts` `mintAndSend`). It was **set** in production on
  2026-09-25 10:44 UTC, so both are now on: newsletter signup is double opt-in (a confirmation
  link is emailed, and the Resend contact is created only once it's clicked), and a minted
  Discord invite is emailed too — both the on-the-spot auto-admit at `/join` and an admin's
  Approve/Resend in the People tab, best-effort in each case. The sending domain
  (`sportsdataverse.org`) was confirmed verified in Resend on 2026-09-25, so that mail can
  deliver; if it stops, check Resend → Domains before debugging the code. Don't assume `RESEND_FROM`
  only turns on the newsletter behavior; it always turns on both at once.
- **`node --test` (`npm run test:lib`) cannot load anything that imports `next-auth`** — it
  hangs/fails outside the Next.js build pipeline. That's why the GitHub contributor check lives
  in its own module, `frontend/lib/contributor.ts` (no `next-auth` import), separate from
  `frontend/lib/auth.ts` which wires it into the session callback. Keep new auth-adjacent logic
  that needs a unit test off `lib/auth.ts` the same way.

## Visual verification — REQUIRED for any UI change

Any change that touches a rendered page, a component, MDX content, or styles — including
"just a copy/colour tweak" — is not done until it has been seen in **all four combinations**:

|                    | light | dark |
|--------------------|-------|------|
| desktop (1280×800) | ✓     | ✓    |
| mobile (390×844)   | ✓     | ✓    |

- **Theme is next-themes, `defaultTheme="dark"`, `attribute="class"`** (`app/providers.tsx`). Emulating
  `prefers-color-scheme` alone never shows light mode, and resizing a window is not a mobile check.
  `frontend/scripts/visual-check.mjs` seeds next-themes' `theme` key in localStorage before load,
  emulates the matching scheme, and fails if `<html>` did not get that class.
- `cd frontend && BASE=<url> npm run visual-check -- / /packages` writes `frontend/img/visual/`
  (git-ignored). `playwright-core` is deliberately not a dependency (`npm i -g playwright-core`); it drives
  your installed Chrome or `$VISUAL_CHECK_EXECUTABLE` (`VISUAL_CHECK_NO_SANDBOX=1` in a root container).
- `/platform/**` is behind GitHub org auth; shoot public `(site)` routes unless you have a session.

## PR evidence — REQUIRED on every PR, posted automatically

Every PR that touches `frontend/` carries three pieces of evidence, all produced by
**`.github/workflows/pr-evidence.yml`** and kept in ONE PR comment that each push updates:

1. **The four preview screenshots** of the PR (the matrix above), above-the-fold thumbnails linking to full pages.
2. **A Lighthouse comparison of the PR against its base** on the same page(s).
3. **Walkthrough videos** of the change being used (below): a scroll-through of every evidence route, plus
   any scripted flow the PR names. Screenshots show what it looks like; the video shows what it does. Both
   are required — the video is not a substitute for the matrix and the matrix is not a fallback for the video.

- **Nothing is built in CI.** Vercel deploys every commit with the real environment and reports it to GitHub's
  deployments API. The workflow waits for the **Preview** deployment of the PR head and compares it with the
  **Production** deployment of the PR's merge-base (falling back to the live site if Vercel no longer lists one).
- **Pages:** an `Evidence routes: /a /b` line in the PR description (max 4); default `/ /packages`.
- **A page the PR adds** 404s on the base, so there is nothing to compare it with: it is measured on the
  PR alone and reported as a new page, not as a failed comparison. A route that 404s on the **PR** is a
  real failure and still fails the run.
- **Flows:** a `Walkthrough steps: scripts/walkthroughs/a.mjs scripts/walkthroughs/b.mjs` line (max 4, must be
  committed files) records those interactions too. A PR that adds or alters an interaction (form, flow, nav,
  toggle, gated page) commits a steps module for it and names it here; a copy/colour change needs only the
  route scroll-through the workflow already records.
- **Not applicable:** a PR that changes nothing under `frontend/` needs no evidence, and says so. A **fork PR** gets
  no evidence run (read-only token, no authorized preview): attach the screenshot matrix from a local
  `visual-check` run and the clips from a local `walkthrough` run by hand — screenshots and video are fine to
  attach, but never type scores or metrics into a PR.
- **When the workflow fails** (usually: the Vercel preview failed to build), fix the cause or explain in the PR;
  never paste numbers the workflow did not measure.
- **Walkthrough video:** the workflow runs `frontend/scripts/walkthrough.mjs` against the PR's Vercel Preview
  (desktop + mobile, default theme), publishes the mp4s beside the screenshots on `pr-previews`, and links them
  in the comment (each link downloads the clip — `raw.githubusercontent` serves octet-stream; GitHub does not inline third-party video). A steps module is
  plain Playwright (`export default async (page, base) => { … }`) — one flow per file, under ~60 s, kept in
  `scripts/walkthroughs/` so the next PR to that flow re-records the same thing. Locally:
  `cd frontend && BASE=$PREVIEW_URL npm run walkthrough -- / /packages` or `-- --steps scripts/walkthroughs/<flow>.mjs`
  writes `frontend/img/walkthrough/*.webm` (+ `*.mp4` with `ffmpeg` on PATH; git-ignored); recording needs
  Playwright's own ffmpeg once, `playwright-core install ffmpeg` (no browser download). Record against a
  deployed preview, never `next dev`; `WALKTHROUGH_SCHEMES=light,dark` when the change is theme-sensitive.
  A clip you record by hand (fork PR, or a flow the workflow cannot reach, e.g. behind `/platform` auth) is
  dragged into the PR description under **Walkthrough** — mp4 or webm, GitHub accepts both.
- **Local run:** `cd frontend && npm run lighthouse-compare -- --base-url https://sportsdataverse.org --head-url "$PREVIEW_URL" --shots / /packages`,
  then `node scripts/pr-evidence-comment.mjs --out img/lighthouse/<run>` for the comment markdown.

Why the method is what it is (the scripts enforce it):
- **Warm-up:** each route is fetched twice on both deployments before measuring, so a cold serverless render
  or an edge-cache miss does not land on one side.
- **Run ranges and floors** (`frontend/scripts/lighthouse-verdicts.mjs`, pinned by `npm run test:scripts`):
  Performance swings 10+ points between identical builds. Every metric keeps its min–max range, and a delta
  is flagged only when the gap between the base and PR ranges clears an absolute floor **and** the median
  moved by a relative floor (Performance, already a 0–100 score, needs only the 3-point gap). These rules
  came from false flags on game-on-paper-app, where the same tooling runs.
- **Server response is reported, never flagged:** Production and Preview differ in edge-cache state.
- **Deployment artifacts are neutralized, not flagged:**
  - Every Vercel Preview injects the Vercel Toolbar (`vercel.live`). It is blocked on both sides; it loads at
    low priority, so blocking it does not move the numbers.
  - Every Vercel deployment URL sends `X-Robots-Tag: noindex` (only sportsdataverse.org is indexable), so
    `is-crawlable` is left out of the verdicts and the SEO row is footnoted (it reads 66, not 100).
  - `plausible.io` loads only in production and is deliberately **not** blocked in Lighthouse: the page
    preloads it at high priority, and simulated throttling turns a blocked high-priority request into a fake
    0.6 s FCP stall. Unblocked, it still costs a Production base ~0.8 s of simulated FCP that no Preview pays,
    so when the base loads a production-only origin the comment drops timing *improvements* (keeping
    regressions, which the handicap only makes conservative) and says so. Screenshots do block it.
    Lighthouse runs record a few pageviews from `*.vercel.app` hostnames in Plausible; filter by hostname.
  - A third-party origin the PR loads and the base does not is reported as a finding (🔴).
  - Never "fix" a deployment difference by blocking a request without re-measuring both ways first.
- **Images** go on the orphan branch `pr-previews` (`pr<N>/<sha7>/…`), embedded through
  `raw.githubusercontent.com` URLs pinned to the commit SHA; no workflow triggers on that branch.

## Reference

- **Deploy:** Vercel (auto-deploy on push to `main`; project root = `frontend/`).
  `frontend/vercel.json` sets `cleanUrls`, immutable font caching, and `/home`→`/`,
  `/rss`→`/feed.xml`, `/sitemap`→`/sitemap.xml` redirects. No `netlify.toml`, no Pages workflow.
- **Domain:** sportsdataverse.org
- **Repo:** github.com/sportsdataverse/sportsdataverse-web
