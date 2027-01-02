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
