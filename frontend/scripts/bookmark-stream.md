# Rehearse a bookmark handoff locally

This disposable trial uses two sets of tables in **one local PostgreSQL database**. The legacy side emulates a document source. It has no Mongo reader, hosted configuration, customer mapping, live request mirroring or traffic switch. All data is generated, including the identity directory. The rehearsal never executes the text of a saved query.

## Run

Use the loopback-only setup in [bookmark-copy.md](bookmark-copy.md) with a new empty trial database. Apply lib/neon/schema.sql followed by scripts/bookmark-stream.sql **in place of** scripts/bookmark-copy.sql. This trial removes site-role mutation privileges for bookmarks, so do not reuse the database for other tests. Use only disposable test roles and set the test-only environment described there. Run `node --test test/bookmarkStream.test.ts` in frontend. The final test skips without the local trial flag. Shut down and discard the temporary cluster after use.

## What the exercise checks

1. Seed a one-to-one roster from explicit synthetic identifiers. Unknown, unverified or conflicting mappings prevent a write. A reversible UUID namespace preserves the original bookmark identifier. Check owner scope independently of the identifier.
2. Fence seed writes and create an immutable snapshot under the same control lock that assigns journal positions. Its database storage is proportional to the snapshot. The application reads up to 100 rows at a time, ordered by the original identifier. Batch progress, payload removal and target writes commit together. Repeat advance after interruption. A missing journal position holds replay.
3. Apply source inserts, edits, deletion, expiry and erasure in order. Prevent identifier reuse after erasure. Compare both stores, including microsecond timestamps and erasure markers, under the control lock before admitting a simulated writer.
4. Compare the independent source list with the restricted website reader. Preserve the actual tie selection at the 200th position. The observer drops unapproved, revoked and over-capacity work. It returns no rows and records aggregate outcomes only. A read exceeding the budget counts as late. Ignoring cancellation retains its slot until completion, so late work cannot start an unlimited backlog. Adapter timeouts are still required. Revoke the roster entry on erasure. Withdrawal aborts queued and running comparisons for that owner. Readers must respect the abort signal. A reader ignoring it still holds its slot and its result is discarded.
5. Record target events under the same lock, freeze both writer paths, drain the reverse journal, verify both sides and only then allow the simulated legacy writer again. If verification fails, leave the stores frozen. A matching trial never authorizes production traffic.

## Remaining evidence

The local transaction lock cannot coordinate separate providers. An actual migration requires independently verified owner bindings, a stable source snapshot and resumable change capture with a common watermark, journal retention and encryption, and cross-store writer fencing. The snapshot and pending events may hold deleted content until consumed. Account for erasure in backups and downstream systems. Verify the independent source's tie order, support existing links at the route boundary, and test sustained shadow performance under representative load before any cohort decision.

## Separate network check

Before any hosted comparison, run the test suite with
`node --test test/trialNetwork.test.mjs`. For an independent handshake check,
call `trialNetwork({ target, host, users, rules })` from `trial-network.mjs`
with the approved trial project inventory. Use the SRV hostname only, the
count of database users and the current CIDR strings. Verify the single
development address against the authorized tester separately. Never pass
a connection string. The check sends no credentials and makes no changes.

Require three certificate-verified connections from the allowed development
client. For a closed preview project, require empty access lists, no logins
and a peer alert from all three nodes. An alert can have other causes.
A timeout, partial inventory or unexpected result requires investigation.
Neither result qualifies a production route. Verify build, runtime, jobs
and rollback independently, including denied clients on the proposed route.
