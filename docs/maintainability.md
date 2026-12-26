# sdv-web maintainability review

Reviewed 2026-12-18 against 661d928. Paths below are relative to frontend unless marked otherwise.
This is a risk-based review of tracked sources, workflows, tests and selected runtime paths.
The original review preceded the production rollout. See the
[counter runbook](../frontend/README.md#deploying-the-view-counter) for the
applied migration and persistent host restriction.

## Post-merge follow-up, 2026-12-19

- The streamed directory could disappear mid-tap while a lazy card loaded.
  Load the card with the directory and preserve early input with native controls.
  PR evidence compares filtered cards against the public API on a cold phone.
- Public catalog reads share a deadline and exclude CMS editor identities.
  The view list selects only slug and count.
- Grid result changes reconcile pins and schema once. Trend option reads stop
  scheduling queries after a switch. Retest releases with both long and wide data.
- All six mobile Lighthouse samples on the home and packages pages must be
  under 2.5 seconds. The platform CI job exercises local Auth.js sessions,
  the member query grid and sign-out. Live GitHub login and warehouse access
  still need a separate integration check.
- Use the [database timing guide](../frontend/README.md#investigating-slow-database-reads)
  to distinguish shared connection waits, checkout pressure and slow reads.
  Collect a representative production baseline before setting latency alerts.

## Follow-up implementation

The table below records the baseline. The branch now includes the following work.

- The view counter uses a single PostgreSQL upsert. Deploy the SQL first, following
  the frontend README. A disposable PostgreSQL 16 database counted all 640 calls
  from 16 clients. That rehearsal used local data only.
- Project writes include the owner condition in the write and inspect the affected
  count. A local MongoDB 8 replay used three public project records. Sixteen
  simultaneous deletes produced one success and fifteen missing-record responses.
- Both public package lists use the same field allowlist. The directory and API
  preserved the 29 captured public records. Pending and internal fields stayed hidden.
- Trend queries and grid state transitions now live in lib/platform. NBA 2025-26
  and CFB 2025 releases exercised actual DuckDB queries. The CFB groups join
  now handles the verified BIGINT key alongside legacy decimal text.
- The manual Python collector now validates the manifest and user inventory. A local
  CSV consumer ran on hoopR and sportypy. The full 26-repository manifest replayed
  with GitHub CLI captures, CRAN and PyPI, yielding 85 distinct contributors.
  A standalone Chromium exercise on 136 week-five CFB rows verified focus,
  original selection, pinning, sorting and the pinned-only toggle.

- Pricing is an org-member preview until `SDV_FLAG_PRICING=on`, which is the one
  launch switch: the route, metadata, noindex, sitemap, account links, footer and
  navigation all read `audience("pricing").everyone`. Short of `on`, membership is
  required and the flag narrows the comparison and Data API audience further. Packs
  use a separate flag.
- Chart rendering moved to components/platform/TrendCharts.tsx. The pin tray
  and hover rail live in GridComparison.tsx. The extraction preserved the NBA
  and CFB chart DOM at 390 and 1280 pixels. A subsequent fix lets the overlay
  status wrap while keeping plots aligned, verified down to 320 pixels.
- Grid navigation and shortcut recognition live in lib/platform/gridKeyboard.ts.
  hooks/useGridFocus.ts owns the roving tab stop and scroll window. Sorting
  keeps the displayed position. Pin and qualifier filters follow the original
  row when possible. The virtual walkthrough exports exerciseVirtualGrid so the
  same assertions run against a mounted capture of 10,000 ESPN CFB drives.
- lib/mdxFiles.ts restricts filesystem reads to three content directories.
  Keep the paths literal for Turbopack tracing. The views API counts published
  posts and snippets only. The build comparison covered text and links on 37 pages.
- The home hero and recent posts render on the server. Public phone layouts
  use system body fonts. Platform pages retain Inter and provide tooltips and
  toasts. AccountKeys mounts its own toast renderer for clipboard failures.
  Only the wordmark and public headline subsets are preloaded. Run scripts/brand_fonts.py with fonttools[woff] to regenerate them.
  Browser monitoring starts after a frame or on the first error, whichever comes first.
  The directory prepares ordered sections and search text on the server.
  A client boundary keeps repeated card markup out of the navigation payload.
  Recheck document size as the directory grows.
  Compare mobile LCP and layout shift on / and /packages in the PR evidence.

## Decision

Keep one Next.js application. Its strongest design is the separation of pure domain
rules from framework code in lib, especially package visibility, ecosystem status
and the platform registry. The highest cost of change comes from inconsistent
data boundaries and client components that coordinate queries, navigation and rendering.
The manual Python job has a separate lifecycle. Splitting the site into services would
add deployments without addressing either problem.

## Original prioritized work

| Priority | Evidence and user impact | Change and acceptance test |
| --- | --- | --- |
| High | Three independent dependency previews reported HTTP 504 on /packages. An independent request also timed out on #205, while #206 and #207 returned 200. lib/ecosystemStatus.ts already bounds its fetch. The directory had no application deadline across connect and find, and failures displayed an empty catalog. The failing upstream is unconfirmed. | This branch limits the directory wait to eight seconds and renders a retry link. A local outage test also exposed blocking reads in the shared ticker. Counts and warehouse facts now have independent three-second budgets. Record connection, query and status durations separately. A preview check should assert a known public package is present, since an HTTP 200 can also display the fallback. Test cold and warm requests. |
| High | lib/supabase.ts addView reads a count and writes count + 1. Concurrent requests can overwrite each other. getViewBySlug also conflates failed reads and absent rows. | Use one database-side upsert with an atomic increment, called via a server-only RPC. Test concurrent first and subsequent views in a disposable database and assert the exact delta. Keep schema and deployment steps together. No SQL changes in this branch. |
| High | app/api/projects/route.ts checks ownership, then updates or deletes by id alone and ignores the result. A concurrent delete can yield a false success. The package API already checks counts. | Retain the owner/admin distinction in the mutation predicate and handle zero matches. Exercise member, non-owner, admin and vanished-row cases with the real driver before release. |
| Medium | lib/packageVisibility.ts has a clear policy. test/packageVisibilityReaders.test.ts relies on statement text, so aliasing a collection can escape the scan. The public projection excludes two fields. Future private fields could reach clients. | Consolidate public document reads in one typed repository with an explicit public DTO. Compare pre/post payloads on redacted captured legacy and approved records. Keep review-only fields out. Retain the scan and test that pending submissions are absent everywhere. |
| Medium | hooks/useBookmarkBlogs.ts parses storage on every operation and uses object identity for duplicates. A reloaded object has different identity. Malformed storage can throw after initialization. | Normalize to an array once, deduplicate by slug and handle blocked storage. Verify add, reload, duplicate add and remove in a browser. |
| Medium | The manual job in root .github/workflows/cron.yml stages tracked changes only. Its output paths are ignored. Root python/data_fetcher.py mixes requests, parsing, Luigi tasks and publishing. Requests at lines 28 and 98 have no timeout. | Decide whether the JSON has a consumer. If retained, publish a validated artifact with a named consumer, add bounded requests and replay real GitHub, CRAN and PyPI captures offline. Compare both key sets in is_project_modified, which currently misses one-sided changes. Keep scheduling disabled until the output contract is exercised. |

## Architecture and readability

The baseline had 471 tracked TS/TSX files outside test and public. Size is useful
when it coincides with several reasons for a file to change.

1. In app/(platform)/platform/trends/TrendsClient.tsx (1,432 lines), start with
   leagueRows, longPoints, widePoints and groupRows around lines 821-983. Move
   query creation and row normalization into lib/platform/trends. Pass a typed
   query runner and explicit season, metric and team inputs. Keep selection and
   cancellation in the client. Replay captured long and wide releases and compare
   points, ranks, missing weeks and ordering before switching over.
2. In components/platform/ResultsGrid.tsx (1,395 lines), isolate pin retention,
   column ordering and selection transitions from DOM measurement and scrolling.
   Unit-test transitions against real result sets. Use the browser walkthrough
   to verify keyboard focus, sorting and pinned rows after a data change.
3. Keep generated lib/platform/metricRegistry.ts (880 lines) out of manual
   refactors. Its header identifies the Python generator and body hash.
   Verify regeneration against the pinned source version when changing metrics.
4. Follow lib/platform's domain grouping for new code. Consolidate related catalog
   helpers when changing them. Avoid a bulk path migration or generic CRUD base
   class. Packages have a publication rule and projects have owner-only mutations.
   The shared concern is parsing and errors, which this branch extracts.

## Tooling, documentation and handoff

- Node 24 and the npm lockfile are the reproducible frontend baseline. This branch
  removes all three explicit-any lint exceptions and runs the existing typecheck
  in the PR job. The public reader converts BSON identifiers and dates explicitly.
  Recheck it against captured records after a schema change.
- Run `npm run lint -- --max-warnings=0` in frontend to check the clean baseline.
  Bookmarks now subscribe to browser storage and write on explicit changes.
  The fixed traffic table renders directly and no longer uses a compiler-incompatible hook.
- The root README now owns setup and verification. The frontend guide maps routes
  to dependencies. The previous guide described a Pages Router and Supabase
  project tables. The current application uses the App Router and MongoDB.
- Before adopting TypeScript 7, validate the ESLint parser and Next build together
  and migrate tsconfig aliases as needed. Keep Node declarations aligned to the
  runtime major. For dependency previews compare /packages content, sitemap
  routes and light/dark rendering before shipping major updates.
- Reproduce with the root README commands. The unit suite covers error envelopes,
  deadline behavior and reader policy. Live authorization, concurrent writes,
  real warehouse parity and third-party availability require separate checks.
