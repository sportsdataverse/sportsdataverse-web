# Synthetic site storage

The isolated adapter covers the saved-query repository, validated join and survey answers and a newsletter request flag. It has no access to API credentials or metering. It never sends invitations, emails or billing events. Account erasure keeps a pseudonymous tombstone and removes child records. The flag is a request, never evidence of confirmed consent.

Use an isolated US East Neon project. Apply schema.sql once as the owner of an empty sdv_site schema. Create sdv_site_client as a restricted login first. Never use a schema owner, an elevated role or credentials from another environment. The test suite verifies the runtime cannot access the API schema.

Run node --test test/neonStage.test.ts from frontend. The Neon contract requires NODE_ENV=test, SDV_SITE_STORE=neon-synthetic, SDV_NEON_STAGE_HOST set to the transaction pool hostname, and SDV_NEON_SITE_PASSWORD supplied through a local secret store. It generates two temporary actors. The form adapter accepts only the server-selected fixture address under example.invalid. Unset configuration keeps the normal site path. Never run the synthetic mode against real accounts or put these settings into a deployed environment.

Transaction-scoped actor context and row policies guard against accidental missing owner predicates. The service role can choose the actor, so the application must derive it from verified identity. A compromised service credential is outside this boundary. This branch intentionally does not map real principals. Before any rollout, implement verified mapping, production intake limits, full consent and deletion workflows, identifier migration, recovery drills and a credential rotation plan. No dual writes or automatic fallback.
