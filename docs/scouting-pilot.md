# Scouting pilot release checklist

Keep `SDV_SCOUTING_PILOT` unset until organization access (roadmap PR-29) can
publish a reviewed report and revoke a member, a contract or an approved
source before the next read. There is no browser route to create memberships,
submit source rows or provision reports. Do not seed customer reports manually.

An approved publisher will own `workspace_scouting_reports` in the website's
Mongo database. Each document uses an immutable UUID string `_id`, one
organization, an active contract and BSON `expiresAt`, named `members` with
an account owner and viewer or editor role, and an explicit `exportAllowed`.
Every contract, membership, note or content change must increment `revision`.
Withdraw access immediately on revocation. Expiry alone cannot enforce this.
Purge records under the contract retention and deletion policy before rollout.

The schema in `frontend/lib/scoutingReport.ts` describes the dated snapshots.
Publish approved five-player season results and optional reviewed transfer
impact for the same opponent, league and season. Omit unlicensed data upstream.
Revoke a report if approved data is withdrawn. Verify the team's ID across both
sources and use the source release dates. A transfer version must match the
approved version for that league. Missing permission or an invalid model hides
the transfer section, notes and download. A report without a transfer source
must contain only notes approved for a lineup-only report.

Give authorized members the private path `/workspace/scouting/<report UUID>`.
Test two accounts, removal during an edit, expiry, a mismatched team,
concurrent saves, transfer withdrawal and JSON export denial before enabling
the pilot. Test against simulated stores until organization access is ready.
