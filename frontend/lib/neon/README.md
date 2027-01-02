# Synthetic site storage

The isolated adapter covers the saved-query repository, validated join and survey answers and a newsletter request flag. It has no access to API credentials or metering. It never sends invitations, emails or billing events. Account erasure keeps a pseudonymous tombstone and removes child records. The flag is a request, never evidence of confirmed consent.

Use an isolated US East Neon project. Apply schema.sql once as the owner of an empty sdv_site schema. Create sdv_site_client as a restricted login first. Never use a schema owner, an elevated role or credentials from another environment. The test suite verifies the runtime cannot access the API schema.

Run node --test test/neonStage.test.ts from frontend. The Neon contract requires NODE_ENV=test, SDV_SITE_STORE=neon-synthetic, SDV_NEON_STAGE_HOST set to the transaction pool hostname, and SDV_NEON_SITE_PASSWORD supplied through a local secret store. It generates two temporary actors. The form adapter accepts only the server-selected fixture address under example.invalid. Unset configuration keeps the normal site path. Never run the synthetic mode against real accounts or put these settings into a deployed environment.

Transaction-scoped actor context and row policies guard against accidental missing owner predicates. The service role can choose the actor, so the application must derive it from verified identity. A compromised service credential is outside this boundary. This branch intentionally does not map real principals. Before any rollout, implement verified mapping, production intake limits, full consent and deletion workflows, identifier migration, recovery drills and a credential rotation plan. No dual writes or automatic fallback.

## Bookmark links in a disposable database

For a fresh synthetic schema, reserve the first eight zero digits of a UUID for the reversible 12-byte Mongo ObjectId mapping. Check older native UUIDs for that prefix before any upgrade and stop on a collision. The web handlers return original ObjectIds, issue new ones at millisecond precision and accept earlier staging UUID links. Sort by creation time descending then ID ascending. A different observed Mongo tie order at row 200 still blocks handoff.

The database owner must verify the synthetic session subject, login and actor together and install their unique binding in `sdv_site.bookmark_owners`. The runtime cannot edit or enumerate the roster. A rename needs explicit reverification. A login alone, a request-body owner or an erased actor never establishes access. Capture and verify the roster alongside the member rows for any future restore.

Run `node --test test/bookmarkLinks.test.ts` for identifier and sign-in checks. For the handler test, follow the disposable setup in `scripts/bookmark-copy.md`, using a separate fresh local database. Set `BOOKMARK_LINKS_TRIAL=local` as well as the copy trial settings. The test runs Auth.js with a simulated GitHub provider and membership check. It checks the callback account against the numeric profile ID, then reads the encrypted session through Auth.js. A synthetic subject encodes that ID solely for this trial. A separate alias represents the lowercased handle in the disposable roster. It is not proof of identity. Never derive a stable subject from a login or a temporary Auth.js user ID.

The sign-in exercise reads the simulated account profile and active organization membership again on each session request, using the same synthetic credential for both. A lookup outage, missing membership, different organization, changed account ID or renamed handle clears the browser session. A new login still needs the reviewed roster binding. No credential appears in the session response.

The offline operator step in `scripts/bookmark-auth.ts` requests a fresh server session alongside an independently reviewed fixture roster. Never expose it as a route or accept a client-supplied session or roster. It inserts one new binding for an active actor, refusing duplicates, expired sessions and mismatches. The real membership guard and bookmark handlers then use the restricted role on loopback. The deployed callback remains unchanged. Real provider checks, membership refresh, safe retry limits and independent owner review remain prerequisites for enrollment outside this trial. A cleared browser cookie does not demonstrate global session revocation.

### Disposable PostgreSQL connection test

Run `node --test test/managed-reconnect.test.mjs` from frontend for offline refusal checks.
For an integration run use only a fresh, isolated PostgreSQL 17 writer named
`sdv_synthetic_ha`. Install `schema.sql` as the test schema owner with the
restricted roles above. Do not use a shared, customer or application database.
Check the target against the trial resource ID outside the test and require
verified TLS for hosted connections. Role and database names alone cannot
establish isolation.

Import `testBookmarkReconnect` from `./test/managed-reconnect.mjs`.
Pass an async function taking a role name and returning a newly connected
`pg.Client` for that role. Use dedicated logins with no administrative privileges
or inherited grants. Set finite connection and statement timeouts. Each call
closes its own connection, including when a transaction is interrupted.
Use only the site client. The test verifies rollback, owner isolation, duplicate
saves and erasure. A synthetic erasure marker remains after success.
Discard the test database after the run. A successful reconnect does not
establish provider failover, replication durability or recovery time.

### Private latency checks

Run `node --test test/private-latency.test.mjs` from frontend for offline tests.
Use `./test/private-latency.mjs` only from an isolated test runner with dedicated,
verified TLS pools and synthetic rows. Pin each pool to its own private writer
and check the cluster identity before connecting. Use the role and database
names from the connection test. Do not point these checks at a production pool.

Call `bookmarkRead(pool, actor, id)` for an existing saved query and use the
separate metering login for `meteredCall(pool, digest, requestId)`. Use an
isolated meter fixture with a unique request ID per call. This covers the
database portion of a successful charge. Reconcile committed IDs after an
interruption before retrying anything.

Measure local pooled calls independently from Worker round trips. Discard
failed connections and include errors in the availability count. Report
successful latency percentiles separately. Scheduled Workers can run in
different locations, so record the sample window and a no-database baseline.
A planned writer change does not establish zone-level recovery.

### Lost metering replies

This drill covers a fixed synthetic operation (one GraphQL row). Run
`node --test test/private-latency.test.mjs` from the frontend for offline tests.
No production module loads the fixture.

Use the isolated PostgreSQL writer and restricted logins above. Install the
staging access schema first, then `test/synthetic-receipt.sql` as the same
migration owner. Supply an idle, autocommit pool for the access login. Create
two active synthetic keys on an empty test account with GraphQL access.
Call `rehearseMeter(pool, digest, otherDigest)` from `test/rehearse-receipt.mjs`.
It hides successful responses, resubmits the original IDs on fresh connections
and races eight attempts on one new ID. Expect three completed requests, two
charges and one refund. Reconcile the returned IDs and monthly total under a
separate audit login. Delete the disposable database after verification.

A confirmation is evidence of the same recorded outcome, never permission to
repeat upstream work. An unmarked reservation, mismatched key or outcome,
pending status or revoked key cannot confirm success. Keep unresolved cases
for reconciliation. Never invent a new ID after losing a reply. This drill
does not prove durability after a server crash or across a billing boundary.

### Recovery acceptance checks

Run `node --test test/continuity-check.test.mjs test/session-continuity.test.ts` from frontend.
These offline checks take no credentials and cannot authorize a release.

Use reconcileMeter on one fresh synthetic run inside one UTC billing month.
Pass acknowledged IDs with accounts and outcomes, all writer receipts joined
to the fixed-operation intent markers and every account counter including
zero balances. The session test checks six independent cookies after a single
membership withdrawal in a synthetic provider.

For each independent client path, pass ordered observations from a single
clock to recoveryWindow. Report successful latency and failed attempts
separately. Require an observed interruption followed by recovery, a maximum
gap of 900 seconds and zero missing acknowledged changes. The maximum gap
includes sampling delays. A planned replacement does not prove crash recovery.
Also measure the full handoff including fencing, archive retrieval, replay
and verification by an independent operator.

### Shared PostgreSQL trial

Use a disposable cluster with two synthetic databases. Revoke PUBLIC
database privileges, including CONNECT and TEMP, and restrict schema
creation. Grant each login CONNECT only on its own database. Use separate
migration roles and revoke database creation privileges after setup.

Call checkSharedLogin in ../../test/shared-login.mjs with a connected runtime
client, its expected role and an async probeSibling(database, role)
callback. Open a fresh connection on that same cluster with the same TLS
settings and credentials, execute no SQL and close any successful connection.
Never supply a live database or credential.

For the trial, cap each database at seven sessions. Allow three for the
read login, two for writes and one for migrations. Reserve the last slot.
Check that the next connection for each full login fails with SQLSTATE
53300 while the other application can connect. Account for all pools
including overlapping deployments before choosing real limits.

Stop each reader separately. Withdraw CONNECT and schema usage, verify
denial on retained and fresh sessions and check a sibling read before
restoring access. Stop writes and reconcile journals before recovery.
Restore each archive separately and check every receipt and replay.
Administration, CPU, disk, maintenance, provider recovery and failover
remain shared. Split for independent recovery or performance requirements.

### Check the empty destination before enabling any login

Run ../../scripts/check-dormant.sql inside a read-only transaction using an independently
verified TLS connection to this product's empty account database. Confirm
the provider project, cluster and private network before connecting. Run
the companion check in the other product as well. Only one result row
with all five values true passes. Missing evidence, unavailable metadata
or an error means hold. The query checks the writer, database limits and
public grants, six disabled role slots, and the absence of application
relations. It does not create accounts or grant rollout authority.

Use this check only before activation. After the first schema, data or
login is introduced, require a separate active-state review. Check trusted
sources, administrator access, backups and actual application bindings
outside SQL. Never use a production credential in these tests.

### Enrollment in the disposable bookmark schema

Use a fresh synthetic schema. The replacement for the old two-argument lookup requires the server session generation as its third argument and locks the matching verified owner for the transaction. Every roster change invalidates earlier sessions. Missing generations fail closed on PostgreSQL. Only the synthetic issuer in the local test is wired for this exercise. Do not deploy the fixture issuer or enable the staged store for real traffic. Follow the [pilot procedure](../../scripts/bookmark-pilot.md) for withdrawals and restores.
