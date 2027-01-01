# Review a pilot offline

From `frontend/`, run the example on Node 24.

```sh
node --experimental-strip-types scripts/pilot-decision.mjs docs/pilot-pending.json
```

The placeholder scope, date and owner illustrate the format. This emits a JSON hold and exits 1. No evidence links are fetched. The command never changes settings, performs a rollback, starts a payment, invites anyone or sends either draft.

## Prepare a private copy

Keep both files outside the repository. Do not add credentials, private logs, account identifiers, direct download URLs or query text. Use UTC timestamps with whole seconds, such as `2026-01-01T00:00:00Z`. Link redacted results using canonical GitHub issue, pull request, Actions run or commit URLs allowed by `lib/pilotReadiness.ts`. A reviewer must open and confirm each link independently.

1. Replace `owner` with one accountable person's handle. Optional `assignments` entries have `gate` and `owner`. The top-level owner covers every other gate. Set `changedAt` to the latest material change across code, policy, data or configuration.
2. Set `pilot.scope` and supply available aggregate observations under `pilot`. The seven gate names are `capacity`, `freshness`, `rights`, `persistence`, `usage`, `support` and `payment`. Use the exact shapes in `lib/pilotReadiness.ts`. The synthetic test fixture documents field types and cannot serve as pilot evidence. Omit unavailable observations.
3. List every affected service under `services`. Each record has `service` (web, api or db), `candidate`, `working` and `evidence`. Use full lowercase Git SHAs for the proposed and distinct last known working revisions. A missing revision holds the `revisions` gate.
4. For `rollback`, use an independently authorized staging rehearsal with an isolated test seat. Record `environment` as `staging`, `startedAt`, `finishedAt`, `evidence` and one `revisions` entry per service with `service`, `from` and `to`. Use one entry in `seats` per proposed plan with `plan`, `sameAccount`, `reauthenticated`, `before` and `after`. Check historical for Plus, add export for Pro, add graphql for Scale and add live for Team. Each list must contain exactly that seat’s capabilities. Test both grants and denials. Retain no identifiers.
5. For `canary`, record the first verified public recovery after rehearsal with `target` set to `public`, `evidence` and the chronological `probes` list (UTC `at`, HTTP `status` or null on timeout, and `contentMatched`). Include failed attempts. Space probes by at least a second. A `simulation` never counts as public evidence. Verify expected content along with HTTP 200. The timer starts at rollback initiation. Missing or out-of-order receipts leave the elapsed time unknown.
6. Each `acceptedRisks` record requires separate `risk` and `mitigation` links, an `owner` and a future `reviewOn` date (YYYY-MM-DD). Enter an empty array only after confirming no accepted risks remain. Omitting this list leaves `risks` unresolved.
7. Run once without `approval`. After a reviewer confirms the evidence, record their `reviewer` handle, `approvedAt`, `evidence` and the exact `fingerprint` in `approval`. Keep the original observation order. New evidence, a changed packet or an approval predating any timed observation or the material change calls for another review.

## Preserve the decision

```sh
node --experimental-strip-types scripts/pilot-decision.mjs "$HOME/private-input.json" > "$HOME/private-packet.json"
```

Use paths outside the checkout in place of the two example paths. Check the exit code before replacing the previous record.

- **1** means HOLD. Preserve disabled controls. Follow `stopConditions` and assign each open item from `carryForward`.
- **0** means OWNER_REVIEW. The recommendation is limited to the reviewed scope. This still requires a separate launch decision.
- **2** means invalid or unreadable input. Keep the previous record and correct the input before review.

For the same pilot, update ledger items by `carryForward[].key` instead of creating a new item each run. Use passing `checks` and their evidence to close resolved items. Reopen an existing key on regression. Keep the internal and customer drafts private until separately approved.
