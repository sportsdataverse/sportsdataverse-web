# Bookmark pilot decision

This rehearsal never grants permission to transfer data, change traffic or switch a writer.
It covers bookmarked Explore queries. Browser-only saves and other site collections have separate lifecycles.

## Qualify a first save

Run from frontend using Node 24 with SYNTHETIC_MONGOD set to an absolute path to a trusted MongoDB Community server binary.

    node --test test/bookmarkAccess.test.mjs

With no binary the test skips. It creates a disposable, authenticated loopback instance with an empty data directory. The setup client closes before runtime checks. Each synthetic environment has a separate writer with find, insert and remove on one collection, and an observer with only find. The test verifies the first save, the owner predicate, the visible deletion, denied cross-database operations, and denial of index, admin and unrelated collection access. This checks local roles in separate databases on one host. Independent hosted projects and operator custody require separate verification.

Use a dedicated bookmark client if adopting this design. The full website also needs other collections and currently creates indexes. Do not replace a whole-site account with a bookmark-only role. Provision collections and indexes first with a separate maintenance identity. Test preview and development bindings on isolated systems. Confirm the credential scope and the account used by each active deployment without exporting secrets.

## Before requesting approval

1. Bind the release to its intended source and check the collection catalog and a count in place. Missing, unreadable and present-but-empty are different states. If absent, repeat immediately before the decision. Hold any import if new records appear.
2. Review the Atlas window and full pool budget with migration-review.mjs. Count monitoring connections, overlap and preview pools. A configured limit is not an observed peak.
3. Resolve unexpected access and confirm grant authority in place. Do not copy ambiguous identities or change access from a test signature.
4. Confirm a separate backup custodian, independent encrypted retention, tested recovery permissions and restoration of the verified owner roster. Reject a stale subject even when row counts match.
5. Require positive fencing of the former writer and full replay before promotion. A client timeout or a local controller rehearsal cannot establish remote fencing.
6. Verify the authenticated stable provider subject, historical links, deleted actors and tied timestamps. A synthetic roster cannot enroll real accounts.
7. Record the operator, stop authority, cohort, time window, scope and explicit decision independently. A first-save test with invented identities does not count as customer shadow evidence.

For an approved comparison, keep the source authoritative. Disable the observer on pressure or drift. On any future writer reversal, freeze both sides, drain, replay and verify the roster and erasures before admitting a single writer. Do not count a zero-sample interval as successful parity.
