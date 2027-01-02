# Bookmark pilot decision

This rehearsal never grants permission to transfer data, change traffic or switch a writer.
It covers bookmarked Explore queries. Browser-only saves and other site collections have separate lifecycles.

## Qualify a first save

Run from frontend using Node 24 with SYNTHETIC_MONGOD set to an absolute path to a trusted MongoDB Community server binary.

    node --test test/bookmarkAccess.test.mjs

With no binary the test skips. It creates a disposable, authenticated loopback instance with an empty data directory. The setup client closes before runtime checks. Each synthetic environment has a separate writer with find, insert and remove on one collection, and an observer with only find. The test verifies the first save, the owner predicate, the visible deletion, denied cross-database operations, and denial of index, admin and unrelated collection access. This checks local roles in separate databases on one host. Independent hosted projects and operator custody require separate verification.

Use a dedicated bookmark client if adopting this design. The full website also needs other collections and, by default, creates indexes. Do not replace a whole-site account with a bookmark-only role. Provision collections and indexes first with a separate maintenance identity. Test preview and development bindings on isolated systems. Confirm the credential scope and the account used by each active deployment without exporting secrets.

## Before requesting approval

1. Bind the release to its intended source and check the collection catalog and a count in place. Missing, unreadable and present-but-empty are different states. If absent, repeat immediately before the decision. Hold any import if new records appear.
2. Review the Atlas window and full pool budget with migration-review.mjs. Count monitoring connections, overlap and preview pools. A configured limit is not an observed peak.
3. Resolve unexpected access and confirm grant authority in place. Do not copy ambiguous identities or change access from a test signature.
4. Confirm a separate backup custodian, independent encrypted retention, tested recovery permissions and restoration of the verified owner roster. Reject a stale subject even when row counts match.
5. Require positive fencing of the former writer and full replay before promotion. A client timeout or a local controller rehearsal cannot establish remote fencing.
6. Verify the authenticated stable provider subject, historical links, deleted actors and tied timestamps. A synthetic roster cannot enroll real accounts.
7. Record the operator, stop authority, cohort, time window, scope and explicit decision independently. A first-save test with invented identities does not count as customer shadow evidence.

For an approved comparison, keep the source authoritative. Disable the observer on pressure or drift. On any future writer reversal, freeze both sides, drain, replay and verify the roster and erasures before admitting a single writer. Do not count a zero-sample interval as successful parity.

## Rehearse restricted site access

Run the same test with the trusted binary, plus `node --test test/webIndexes.test.mjs test/migrationInventory.test.mjs`. A second drill starts three separate authenticated loopback servers. Each has its own bootstrap, maintenance and application credentials. The synthetic administrator pre-creates collections and closes. Maintenance provisions nine indexes across seven collections. The application checks their definitions, exercises a subset of the site operations, and must fail on forbidden writes. Application pool events measure bounded checkout capacity and closure locally, excluding monitor sockets. They cannot establish hosted headroom.

The candidate actions in web-roles.ts apply only to the named database and collections. They cover the inventory, not every possible request. Disable unused feature permissions. Keep identity and environment separate across hosted projects, network rules, secrets and deployments. No administrative, maintenance or reporting secret belongs in a site build. Review and provision indexes out of band with the maintenance identity. Do not grant the runtime index creation to handle a mismatch.

The staged runtime uses MONGODB_INDEX_MODE=verify to inspect existing indexes. Missing, hidden, malformed or incompatible definitions fail verification. Leave it unset only for existing deployments that still manage their own indexes. Validate all routes and confirm the active deployment binding in an isolated environment before considering a change. An index check may be cached or handled by a caller, so require an independent preflight before enabling traffic. A rollback must preserve verified definitions and the approved access boundary.

## Review a source with no historical records

The offline firstSaveReview helper requires the normal migration evidence and a fresh catalog and count bound to the release. Repeat the inventory inside a write fence for the actual decision. Unknown or nonzero counts block this path. Reconcile key exceptions and grants separately using issuer authorization, scope and expiry. Neither inactive credentials nor an empty collection prove ownership. Require a named stop operator, independent restoration, remote writer fencing and stable provider enrollment.

For an explicitly approved first-save protocol, exercise owner-only create, read and delete with a denied second owner, replay the deletion and verify it stays absent. Stop on a mismatch, backlog, connection pressure or loss of custody. Drain and verify replay before resuming a single writer. The helper accepts only summary evidence. It does not grant traffic, start a clock, waive the comparison or staff observation periods, or authorize a transfer.

## Prepare isolated hosted trials

Use scripts/atlas-roles.ts to produce the two Atlas custom role definitions for each trial. Check the full action and collection pairs against the intended project before granting access. Keep maintenance external to the application. Its job is to create the nine indexes over existing collections. Use a separate cluster-scoped login for each role, with expiring access from a single approved address. Verify the database inventory before any write. Use unique synthetic data, exercise denied reads and writes, remove the fixtures and temporary access, and check the remaining counts.

The staging adapter uses the platform environment and the corresponding SDV_ATLAS_DEVELOPMENT_HOST or SDV_ATLAS_PREVIEW_HOST. Verify the bare SRV hostname independently against the approved project. Require MONGODB_INDEX_MODE=verify. Accept one credential representation only.

- For isolated trials, supply the matching environment password as 32 to 128 base64url characters without padding. Omit the shared variable names.
- To support releases that still read MONGODB_URI and DB_NAME, scope each variable to exactly one target. Use the named runtime role, a fresh 72-character lowercase hexadecimal password, the exact target host and the fixed TLS, authentication and pool options in atlasBinding.ts. Omit the separate password. Credentials and database names from another environment must fail before the driver connects.

Do not assume the checked index path exists in older releases. Provision indexes under a separate identity. Keep preview access denied without a trusted route. Never reuse a production credential to fix preview builds.

Unlabelled local runs accept only simple loopback connections. A production deployment would require an explicit production label and the existing URI and database settings. Do not activate this branch on an existing deployment. First separate the inherited credentials in an approved change window, verify project and branch overrides, and prove each environment in an independent build. A test of the adapter cannot revoke a secret already supplied to older builds. Neither a role test nor isolated project metadata authorizes a rollout.

## Rehearse readmission and a stop

Before opening an isolated pilot, designate the stop operator and confirm the independent restore operator can recover the checkpoint without the original machine or account. Record the binding inventory, the current and fallback revisions and the workload reserve privately. Do not accept proxy log counts as matched requests or an absent collection as a completed comparison.

In the local session drill, rotate the server enrollment generation on every withdrawal. Test a browser that made no requests during the entire absence. Its previous cookie must fail even after the member returns. Require a fresh authorization and a new enrollment. On a fresh synthetic schema every roster update rotates the generation. The database locks the matching enrollment during the bookmark transaction. The test issuer binds this value at sign-in. A hosted issuer must consume a reliable withdrawal feed. An identity provider returning only current membership cannot reconstruct that history.

Stop on a wrong owner, identity mismatch, missed deletion, capacity warning, loss of monitoring, or conflicting writers. Stop admission, drain requests, deny both retained and new sessions, take a checkpoint and reconcile the journal. Test the fallback with restricted credentials. Resume only one writer after review. Keep the first save off if either an unexpected record or an unknown inventory appears.

### Verify retirement in an isolated project

Use the operator-only observeRetirement helper in scripts/retirement.mjs with three independent read callbacks. Return true only after a successful authorized operation on the intended database. Supply the original client with retries disabled, a new client for each attempt using the same disposable account, and a separate replacement account. Check all three before retiring the disposable account out of band. Poll the returned function until both old reads fail explicitly and the replacement succeeds. Never log connection details or raw errors.

Track connection closures separately. If the retained socket changed, repeat the exercise. A transport error, metadata change, sign-in page or fixed wait cannot establish retirement. Keep the application fenced until all old pools are drained and the replacement is confirmed. Never run this exercise on the active site.

With admission closed after a restore, reconcile erasures and the owner roster against a current independent record. Invalidate all restored sessions and rotate every recovered enrollment before reopening. A restored database can contain previously withdrawn approvals. If the independent history is unavailable, keep access closed.
### Older website builds during credential rotation

The offline compatibleWebRole helper describes the transitional website login. Bind it to one named application database and one cluster only. Builds that still call createIndex need that action on seven specific collections. Atlas grants the action per collection, so it cannot restrict the caller to the nine expected index definitions. Verify those definitions separately. The regular trial role keeps index creation disabled.

Before changing a binding, verify every consumer and the current source revision. Rehearse first use on an empty isolated database, including both expiring workspace collections. Reject access to unrelated collections. Keep a tested fallback release using the replacement login. Verify fresh and retained clients, check public reads against a baseline, and confirm the database name and unrelated environment settings have not changed.

After a release using precreated indexes is proven, remove the compatibility grants. Retire the old identity only after its consumers have moved or stopped. Old deployment snapshots may retain a prior value, so prevent a rollback to builds with a retired login.

## Private read rehearsal

The optional loopback test in `test/bookmarkLinks.test.ts` installs
`private-bookmarks.sql` after the site schema in a fresh disposable
database. Use a dedicated, unprivileged `sdv_route_reader` with no inherited
roles. Deny it connections to other databases. The projection returns only
the ordered first 200 storage IDs for a verified fixture. Compare them to
mapped IDs on the trusted side. Never send a saved query or connection
string through the transport.

Issue one short-lived service credential per enrollment, outside the
browser. Install one matching lease as the schema owner. The private
handler checks its caller and the expected session tuple. PostgreSQL
rechecks the active generation, the server start time and the 15-minute
lease while holding row locks. Delete the lease to withdraw the route and
drain in-flight reads. After a restart or recovery, require a fresh
verification and rotate both the lease and service credential.

Run `node --test test/privateBookmarks.test.mjs` for offline rejection tests.
The handler takes a trusted pool with bounded connection and statement
timeouts. It must stay behind an authenticated private binding. No public
listener, production credential, enrollment service or routing change
is included. The service header is an internal check and cannot replace
provider authentication or a secure network path.
