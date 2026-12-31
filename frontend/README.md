# SportsDataverse web application

Start with the [root setup and verification commands](../README.md#local-development).
The environment template is [.env.example](.env.example). Keep secrets out of
`NEXT_PUBLIC_*` variables, which are bundled for browsers.

## Browser review

Run `npm ci` and `npx playwright install chromium` in this directory.
Start the app using the root setup instructions, then run `npm run test:review`.
The default origin is `http://127.0.0.1:3000`. For a public preview set
`SDV_REVIEW_URL` to its HTTPS origin without credentials or a path.
In VS Code, open this directory with the Playwright Test extension and
select the mobile-light and desktop-dark projects in the Testing pane.

The suite uses signed-out contexts and built-in practice data. It checks
admin gates in HTML and React Flight, keyboard interaction, chart and CSV
agreement, viewport overflow and automated axe checks. It blocks third-party
page requests. Run `npm run test:lib` for the modeled roles and plan matrix.
These tests do not verify signed-in sessions or replace manual keyboard,
screen reader and visual checks. Keep local artifacts out of commits.

## Where to work

| Area | Source | Setup |
| --- | --- | --- |
| Public site | `app/(site)`, `components/site`, `posts`, `snippets`, `static_pages` | MDX lives in this repository |
| Package and project management | `app/api/packages`, `app/api/projects` | [MongoDB and GitHub login](SETUP-packages-auth.md) |
| Membership and surveys | `lib/join.ts`, `lib/people.ts`, `lib/survey.ts` | [Community services](SETUP-community.md) |
| Analytics | `app/(platform)`, `components/platform`, `lib/platform` | [Platform setup](SETUP-platform.md) |
| Blog views | `app/api/views`, `lib/supabase.ts` | [Supabase schema](supabase/schema.sql) |

Public package reads must apply `PUBLIC_PACKAGE_FILTER`. Reads returning documents
also need `PUBLIC_PACKAGE_PROJECTION`. Legacy entries can be public even when
`published` is false. Only the member review page may list unapproved submissions.
Run `npm run test:lib` after changing these queries. The public API and directory
share an eight-second connection and query budget. An unavailable read returns
the API's existing 500 error or the page's retry prompt. Check slow-read logs
for connection, query and ecosystem summary timings. Public packages omit
`createdBy` and `updatedBy`. View list rows contain only `slug` and `views`.

PR evidence publishes media on the orphan `pr-previews` branch. The workflow
writes a branch-specific Vercel opt-out in that branch's `frontend/vercel.json`.
Check that the screenshots resolve and the actual PR head still deploys.

## Verifying a release

PR evidence requires three mobile Lighthouse runs each on `/` and `/packages`.
Every preview LCP must be below 2500 ms. Vercel sets
`VERCEL_PREVIEW_FEEDBACK_ENABLED=0` for the Preview environment to keep
feedback injection out of startup. The setting applies to new preview builds.
The evidence artifact records browser and tool versions in `tool-versions.txt`. Inspect the per-run reports in the
GitHub Actions artifact when a median hides an outlier. Check the LCP element,
blocking requests and preview-only scripts before changing loading behavior.

For the platform smoke test, use the `platform` job in
[unit-tests.yml](../.github/workflows/unit-tests.yml) or run `npm run build`
then `node scripts/check-platform.mjs` here with a disposable MongoDB 8 on
127.0.0.1:27017, playwright-core and Chrome (`VISUAL_CHECK_EXECUTABLE`).
Use a clean checkout without production environment files. The test starts
its own Next server, issues short-lived Auth.js sessions with a random secret
and serves captured CFB API rows, release metadata and CSV excerpts locally.
It checks access control, duplicate filters, curl, CSV, keyboard state after
reload and sign-out. Query Builder runs SQL at and beyond the 2,000-row
preview limit on the 2025 weekly CFB release's team IDs. Explore tests
drafts and failed runs against downloaded CSV contents, saves and restores
a query through MongoDB, simulates bookmark failures and delays a real
worker response across a season change. The live GitHub OAuth handshake,
org membership lookup and remote Data API are outside its scope. The empty
test database has no warehouse heartbeat, so the public figures may be absent.
The SQL regression check holds the installed DuckDB worker until a newer API
result is visible. Only the matching DuckDB JSON extension can load remotely.

Before opening sales, run `node scripts/check-prelaunch.mjs` with Node 24.
This read-only production check expects anonymous pricing and workspace requests
to return 404, signup and preview to be off, the tutorial to return 200 and
the six-plan API to report uncached dataset availability. A hold exits 1.
This does not verify authenticated access, payment, tax or actual dataset contents.
Retire these closed-site expectations when the rollout audience changes.

Run `node scripts/check-platform-live.mjs` for the public provider and guest
checks. For a release, run it locally with `--member` and complete GitHub login
in the temporary Chrome window. It verifies the real Auth.js membership and
a one-row CFB read on www.sportsdataverse.org, then closes the window. It
does not save cookies or log user details. Keep this interactive mode out of CI.
The isolated platform job exercises the same membership assertion, exact
one-row query and projected fields against a captured CFB release. It also
confirms that guests and non-members cannot issue that query.

## Investigating slow database reads

The [production catalog workflow](../.github/workflows/catalog-health.yml)
is scheduled to check the public package API and rendered directory every 15 minutes. It fails
after three unsuccessful attempts ten seconds apart, including a missing
flagship, a fallback document, a missing `Server-Timing` catalog duration or
a public read taking at least 1000 ms. The job summary separates server read
time from full request time. Inspect the latest production deployment and
logs before attributing a failed probe to MongoDB. The workflow also checks
the GitHub provider and guest denial independently. It needs no secrets.

Run `node scripts/check-production.mjs` **outside Actions** for an independent
check every 30 minutes. It runs the schedule, catalog and guest probes even if another
probe fails. A nonzero exit lists the failed checks. A schedule-only failure
means the live site passed while monitoring coverage needs investigation.

Use `node scripts/check-catalog-schedule.mjs` to diagnose missed runs. It uses public GitHub history and exits nonzero unless both most recent
completed scheduled runs succeeded and were created within 90 minutes.
The four staggered triggers give six opportunities per window. Only
scheduled events on the default branch verify the new cadence after merge.
A manual dispatch or rerun of an older job cannot establish fresh coverage.
On failure, check the workflow history and run both live probes independently.
The checker reports stale coverage separately from unsuccessful runs.
A GitHub API error means schedule health is unknown. Compare the scheduled
runs' creation times with their actual starts. A long gap between creations
with immediate starts points to trigger delivery, not probe runtime.
[GitHub documents delayed and dropped schedule events](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule).
Keep the independent probe running during gaps.

Run `node scripts/check-catalog.mjs` to reproduce the probe, optionally with a
deployment URL. For an aggregate report from a linked Vercel project, run

```sh
vercel logs --environment production --since 1h --query db.latency --json | node scripts/db-latency.mjs
```

To accumulate enough samples across retention windows, add
`--snapshot <new-file.jsonl>` to the Node command. Use absolute UTC
`--since` and `--until` boundaries on the Vercel command and store snapshots
outside the checkout. The CLI must include the final JSON summary. Shorten
the interval if the response is paginated, truncated or missing records.
Snapshots contain the time range and only operation, duration, outcome and
sampling rate. Existing files are never overwritten.

Combine non-overlapping windows from the same environment by piping their
JSONL to the reporter. For example, in PowerShell run
`Get-Content $first, $second | node scripts/db-latency.mjs`.
Check the listed intervals for gaps. Estimates cover only the observed
windows. Percentiles and timeout rates require at least 100 observed events
per operation. A missing sample is not a zero.

Filter server logs on `event = db.latency` and group by `operation` and
`outcome`. Check timeouts and errors first. Compare slow package reads with
`client.connect` and `pool.checkout` in the same time window.

- `connectMs` measures the caller's wait for the shared client. `queryMs` is
  the remaining elapsed time, including pool waits, network and decoding.
  A checkout may include opening a socket. Do not sum these overlapping times.
- `budgetMs` is the caller deadline. A timeout can leave shared work running.
  `warehouse.status` measures the Mongo read of heartbeat records, independent
  of the freshness or query latency reported by the warehouse itself.
- All errors, timeouts and slow events (checkout ≥100 ms, others ≥1000 ms)
  are logged, along with 5% of other successes. Weight each event by
  `1 / sampleRate` when estimating counts or percentile distributions.
  For example, estimate a timeout rate per operation by dividing timeout
  count by the sum of those weights. Raw log percentiles overstate latency.

## Deploying the view counter

Production applied migration `20261219050410` (sdv_web_atomic_view_counter)
during the PR #210 rollout. A persistent Vercel rule denies counter POSTs
outside `sportsdataverse.org` and `www.sportsdataverse.org`. Preview and old
deployment URLs share the database. Expect a 403 for their counter POSTs and
leave GETs available. Keep this restriction when removing a temporary pause.

For a migration rehearsal, apply the schema to a disposable database. Run
concurrent increments against both a new and an existing slug. Check exact
deltas and verify that anon and authenticated roles cannot execute the RPC
or write the table. Never point a load test at production.

The old client writes an absolute count. A late write from it can overwrite
an increment that the new client has already acknowledged. There is no event
log to recover such a loss. Use this sequence for every deployment sharing
the same Supabase project, including previews.

1. Pause POST requests to `/api/views/:slug` at ingress and stop any other
   view writers. Wait for in-flight writes and retries to finish. Leave reads on.
2. Confirm that the server uses a server-only service-role key. Apply
   [schema.sql](supabase/schema.sql) as the database owner. The transaction
   retires the old anonymous write policies and grants, installs
   `increment_view(text)` and verifies effective permissions. If it fails,
   investigate inherited grants before retrying. No backfill is needed.
3. Deploy all writers. Route traffic away from older versions and disable old
   preview writers. With public writes still paused, check that a controlled
   request for a published slug returns 204 and increments the count once.
   Restrict any temporary exception to the verified new deployment, tester,
   method and path. Remove it before reopening production and confirm a
   non-production POST with an invalid slug receives the ingress denial.
   A missing RPC or insufficient privileges returns 500.
4. Reopen POSTs only after all active writers use the RPC. If writes cannot
   be drained, defer the rollout.

For rollback, pause and drain writes again before switching any version.
Keep the RPC, service key and restricted grants. Prefer rolling back the UI
while retaining the atomic writer. If restoring the legacy writer is unavoidable,
retire all RPC writers first. Verify that the deployment taking traffic has
the server-only service-role key. An older deployment using the anonymous key
can still read counts but cannot write them. Redeploy it with the service-role
key if necessary. With public writes still paused, send a controlled POST to
that deployment for a published slug and confirm the stored count increases
by exactly one before reopening writes. If the check fails, keep writes paused.
The old counter can still lose concurrent updates.

## Contact form

The EmailJS form in `components/Contact/ContactForm.tsx` uses the following settings.

* `NEXT_PUBLIC_YOUR_SERVICE_ID`: Go to the [Admin Panel](https://dashboard.emailjs.com/admin) of [emailjs.com](https://emailjs.com). If you haven't already added a service then Click on the **Add Service** Button as shown in the image

    ![](https://i.imgur.com/bK5wzkD.png)

    Then choose any method you want I am using **Gmail**

    ![](https://i.imgur.com/zTrFCNJ.png)

    * Then first click on the **Connect Account and log** in with your Gmail account that you want to use to get the emails from.

    * In the second step click on **Create Service** and then copy the **Service ID** and add this ID to `NEXT_PUBLIC_YOUR_SERVICE_ID` in `.env.local`


    ![](https://i.imgur.com/c8ZkUf5.png)

* `NEXT_PUBLIC_YOUR_TEMPLATE_ID`: To get the Template ID visit the [Email Templates](https://dashboard.emailjs.com/admin/templates) section and click on **Create New Template**.

    ![](https://i.imgur.com/TQLrQuz.png)

    And then you will see a window where you can edit your email template after you are satisfied with your template then click on the Save button in the top right corner.

    ![](https://i.imgur.com/98adqhN.png)

    After that you will have your Template ID as shown in the image below:

    ![](https://i.imgur.com/pcqKu3f.png)

* `NEXT_PUBLIC_YOUR_USER_ID`: To get your User ID, Go to [Account](https://dashboard.emailjs.com/admin/account) and then you will be able to see it:

    ![](https://i.imgur.com/oU3tBiY.png)
