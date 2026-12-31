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
  "controls": {
    "isolatedTarget": true, "scopedCredentials": true, "encryptionVerified": true,
    "authorizationParity": true, "deletionReplayed": true, "monitoringTested": true,
    "independentReview": false, "temporaryCopiesTracked": true
  }
}
```

Use the age of lost writes and elapsed time to verified service against pre-agreed maximums. Compare server and driver versions, index options, validators, uniqueness and expiration separately. Test rollback after new writes using a reverse synchronization drill before marking that flag.

An independent reviewer should inspect the evidence for each control. Confirm separation from other environments, temporary least-privilege roles, transport and storage encryption, allowed and denied operations by role, replay of deletions since backup, working alerts, and a disposal owner and deadline for every temporary copy. Keep evidence in restricted storage outside the repository. Mark unverified controls false.

The example holds for rollback and independent review. Exit 2 rejects malformed input, 1 holds and 0 requests review only. The checker cannot verify attestations, connect, move data, authorize cutover or close an incident.
