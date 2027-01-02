# Review an offline restore rehearsal

From frontend run `node --experimental-strip-types scripts/migration-check.mjs rehearsal.json` with Node 24. Start with a synthetic dataset in an isolated environment. Independently list every collection as an ordinal from 1 through expected. Include empty collections. Use one consistent checkpoint with all writers stopped and expiry accounted for. Compare content privately against the same checkpoint, then record only aggregate counts and true or false. Do not include names, hashes, keys, logs or documents.

```json
{
  "drill": {
    "expected": 1,
    "source": [{"ordinal": 1, "records": 32, "indexes": 2}],
    "restored": [{"ordinal": 1, "records": 32, "indexes": 2,
      "contentMatches": true, "indexDefinitionsMatch": true,
      "uniquenessMatches": true, "expiryMatches": true, "validatorsMatch": true}],
    "compatibleVersions": true, "writesFrozen": true, "reverseSyncTested": false,
    "recoveryPointSeconds": 0, "recoveryTargetSeconds": 0,
    "elapsedSeconds": 540, "timeTargetSeconds": 900
  },
  "custody": {
    "capturedBy": 1, "restoredBy": 2, "separateStorage": true,
    "originalAccountDisabled": true, "originalMachineUnavailable": true,
    "separateKeyAccess": true, "alteredCopyRejected": true
  },
  "receipts": {
    "acknowledged": 40, "matched": 40, "missing": 0, "changed": 0,
    "unexpected": 0, "pending": 0, "duplicates": 0
  },
  "controls": {
    "isolatedTarget": true, "scopedCredentials": true, "encryptionVerified": true,
    "authorizationParity": true, "deletionReplayed": true, "monitoringTested": true,
    "independentReview": false, "temporaryCopiesTracked": true
  }
}
```

Require zero lost acknowledged changes and verified recovery within 900 seconds. Start timing before retrieval and fencing, and include replay and restricted application checks. Match each original acknowledgment to its effect in the restored store. Count confirmed retries of the same operation only once. Distinct changes may affect the same record. Record each discrepancy separately, including unexpected effects. Empty or missing receipt evidence keeps the drill on hold. Compare server and driver versions, index options, validators, uniqueness and expiration separately. Test rollback after new writes using a reverse synchronization drill before marking that flag.

An independent reviewer should inspect the evidence for each control. Confirm separation from other environments, temporary least-privilege roles, transport and storage encryption, allowed and denied operations by role, replay of deletions since backup, working alerts, and a disposal owner and deadline for every temporary copy. Keep evidence in restricted storage outside the repository. Mark unverified controls false.

Use stable, positive operator numbers from one private roster. A second person retrieves an independently retained archive and its key through separate access paths. Deny that person the original account and machine for the exercise. Leave production accounts unchanged. Verify a damaged copy fails before restoring the intact one. Keep the start of retrieval inside the measured window. An independent review alone cannot substitute for that handoff.

The example holds for rollback and independent review. Exit 2 rejects malformed input, 1 holds and 0 requests review only. The checker cannot verify attestations, connect, move data, authorize cutover or close an incident.
