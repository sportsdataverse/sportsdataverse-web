# Handling private data

Report concerns via [the private channel](SECURITY.md). Keep case notes and supporting evidence in restricted storage. Do not put identifiers in repository discussions, public build logs or screenshots.

## One case for each request

Verify the requester through a trusted channel for each account. A shared email address alone does not establish ownership across services. Record a random case reference, scope, owner, request and due dates, identity check result, processor status, exceptions and next check. Limit identifiers to the minimum required for matching. Remove the mapping only after the entire requested scope is verified complete, every processor result is reconciled and the relevant backup retention window has expired, subject to applicable holds.

| Scope | Operator check | Completion evidence |
| --- | --- | --- |
| Community | Distinguish opt-out from erasure. For erasure confirm submissions, survey, fulfillment and unpublished listings in scope. Start removal from People. | Recheck pending removals, dependent records and processor status. Review published attribution separately. |
| Email | Check consent and any provider-only record separately. Do not merge identities, recreate contacts or override suppression to test a removal. | Verify absence of the linked contact, or document a required suppression or retention exception. For an ambiguous result, verify in the provider console before retrying. |
| API | Confirm account scope separately. Check sessions, keys, saved work and active subscriptions with their owners. | Record API outcome, verify revocation and check any downstream jobs. A lost answer requires reconciliation. |
| Other copies | Check exports, fulfillment, billing, audit records, logs and backups against the current retention policy. | Record disposition and expiry per copy. Protect the deletion journal separately for restore replay. |

Keep partial cases open. Use the same reference for retries. Escalate unknown results. Close only after verifying the requested scope and communicating any retention exceptions privately.

## Release and access review

Before expanding access, after role changes and at least quarterly, have each service owner attest to named admins, MFA, service identities, backup access, log retention and last use. Review GitHub, the deployment provider, database, email and billing separately. Remove unnecessary access via the normal approval path. Use separate production and preview credentials, data and roles. Keep publishing privileges out of jobs that run PR code.

Record the reviewed revision, advisory reviewer outcome or gap, tests, deployment, previous good revision and rollback owner. Recheck late results against the deployed revision. For dependency alerts record affected versions, build or runtime usage, urgency, tested upgrade and closure result. Hold an affected release until material findings are addressed. Record any emergency exception with scope, owner, expiry and next-day follow-up.

### Rolling back with pending removals

Pause intake, automated sync and People actions before returning to a version that cannot honor pending removals. Drain active workers. Finish each open removal or carry its restricted case mapping forward to a compatible version. Keep intake and actions paused while any pending case lacks protection. Check each person's dependent records, contact suppression and Resend outcome before resuming. Do not release a stalled contact reservation on elapsed time alone. Verify the worker has stopped, reconcile the provider result with the same owner and record the operator decision before clearing the marker.

## Exercise in isolation

1. Confirm the drill lead, observer, time limit, maximum acceptable data loss and recovery time. Use synthetic identities and a separate database. Disable outbound sends, jobs, analytics, webhooks and production credentials. Stop on unexpected connectivity.
2. Create two distinct test accounts, community submissions and contact fixtures. Record scope, counts, access matrix, indexes and backup timestamp. Back up using the approved encrypted path. Verify expiry and access. Keep a journal outside the snapshot.
3. Simulate an interrupted removal for one identity. Check suppression during interruption, retry and verify the unaffected identity. Record a second write after the snapshot. Check the API and provider in separate test environments.
4. Restore to a fresh target under a restricted role. Time provisioning through validation. Replay changes and erasures in order before enabling reads or writes. Check counts, unique keys, expiry, denied access and the untouched account. Reapply the journal and confirm no duplicates or resurrected data.
5. Exercise rollback after a new write. Quiesce writes, reconcile the journal back to the old target and verify the same invariants. Stop on drift or unknown permissions. Record measured recovery time and lost writes. Destroy test copies, revoke temporary access and record disposal.
6. With the responders' agreement, send a synthetic private report, record acknowledgement and escalation times, walk through containment, notification assessment and recovery. Record misses and retest dates.

Record a hold if any step lacks evidence. Local fixtures cover only parts of this protocol. They cannot establish provider delivery, backup coverage or actual recovery time.
