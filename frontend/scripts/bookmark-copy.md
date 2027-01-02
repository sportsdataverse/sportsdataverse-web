# Local bookmark migration rehearsal

This exercise copies invented Explore saves into an empty, disposable PostgreSQL database. The site never imports the copier. No hosted credentials, environment selection changes, real exports, mail or API calls are involved.

## Run

Run `node --test test/bookmarkCopy.test.ts` in frontend with Node 24 for the offline contracts. The database case skips unless explicitly enabled.

For the database case use a fresh disposable local PostgreSQL cluster listening only on 127.0.0.1. Use separate temporary passwords and a non-default port above 1023. Create the database `sdv_bookmark_trial` and schema `sdv_site` with the role `bookmark_trial` as owner. Create the separate login `sdv_site_client` with no special privileges. As the owner apply `lib/neon/schema.sql`, then `scripts/bookmark-copy.sql`. Do not use a shared database. The test deliberately changes and erases invented records.

In the isolated test process set NODE_ENV to test, BOOKMARK_TRIAL_RUN to local, BOOKMARK_TRIAL_PORT to the local port and BOOKMARK_TRIAL_OWNER and BOOKMARK_TRIAL_SITE to the respective temporary passwords. Leave VERCEL unset. Repeat the test command. Expect five passing tests, an aggregate parity report and cohortAuthorized false. Discard the entire temporary cluster after the run. A second run of the test needs a new cluster.

## Contract and remaining work

- Supply the full immutable snapshot, ordered by ObjectId, a separately counted total and a contiguous change journal beginning after the snapshot. The caller must guarantee a consistent cutoff. This local exercise holds the snapshot and journal in memory. It does not capture a MongoDB change stream.
- The source must contain synthetic actor IDs and canonical millisecond timestamps. The target stores a reversible 12-byte ObjectId in the last 12 bytes of its UUID. The SQL field is opaque text. Each batch locks a single progress row, verifies the snapshot and applied journal prefix, and commits the rows and progress atomically. Resume with identical input or an extended journal. A deletion precludes later reuse of the ID.
- Compare after pausing the copy. Supply a fresh full read at the same cutoff plus the observed owner-specific website lists, including empty lists. The full read checks data outside the newest 200. The list comparison uses the restricted website reader and checks order and tie selection. The staging Mongo reader breaks timestamp ties by ascending ObjectId, matching the imported UUID order. Check the actual source index and query plan before enabling this sort on live data. Compare the visible list at the cutoff, including the boundary after a deletion.
- A match cannot authorize traffic. Before a live pilot, the remaining work includes verified owner mapping, public identifier compatibility, a bounded-memory snapshot reader, durable source journal and cutoff verification, protection of deletions, role isolation, encrypted recovery and rollback, and observation against actual traffic under separate approval.
