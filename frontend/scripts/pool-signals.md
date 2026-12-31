# Application pool incident evidence

From `frontend`, pipe approved `db.latency.window` snapshots created by
`scripts/db-latency.mjs --snapshot` into the offline reporter. Use one deployment,
region and environment per run. Keep the snapshots outside the checkout.

```powershell
Get-Content $before, $after | node scripts/pool-signals.mjs
```

The output is one JSON summary. Save it alongside the corresponding Atlas
evidence. A public read cannot prove recovery. The report retains UTC windows,
counts, estimates and open questions. It drops event details and region labels.
No connection, credential or raw log is required.

Use adjacent windows of identical duration for churn comparisons. For each
window the checkout distribution includes completed loans and failed attempts.
Timeout and error counts are observed. Rates and nearest-rank percentiles use
inverse sampling weights and require 100 observations. A fast call sampled at
5% represents 20 calls. Null means unknown.

## Optional evidence

Add these fields to a copy of a snapshot line only when you can independently
verify the counters for that interval. The numbers below illustrate the format.

```json
{
  "cold": {"coldRuntimes": 4, "connectionAttempts": 6},
  "sockets": {"created": 10, "closed": 4, "idleClosed": 3},
  "pairedReads": [
    {"packageRegion": "iad1", "staticRegion": "iad1", "packageMs": 35, "staticMs": 10}
  ]
}
```

- Count every client connection attempt by the newly started runtimes, including
  retries. Sampled successful connects cannot supply that numerator.
- Count full application socket creation and closure events. Exclude driver
  monitoring traffic. Pressure summaries fire on failures and cannot establish
  complete windows on their own.
- Pair a successful public `/api/packages` read with a same-region static read
  from the same client and time window. The result is the median of paired
  differences in milliseconds, package minus static.

## Staging check

Use only approved isolated staging telemetry. Match socket closures to the
sockets created by the synthetic burst before aggregating. Observe past the
effective idle timeout and the next driver cleanup cycle. Both timestamps must
fall inside the staging snapshot. Add this field to that record.

```json
{
  "retirement": {
    "environment": "staging",
    "burst": {
      "lastReturn": "2026-12-31T10:00:00Z",
      "observedUntil": "2026-12-31T10:02:00Z",
      "idleLimitMs": 60000,
      "created": 5,
      "idleClosed": 5
    }
  }
}
```

Run `node --test test/driverPool.test.ts test/mongoPool.test.ts test/dbTiming.test.ts test/poolSignals.test.ts`
to exercise the locked driver with simulated sockets and replay redacted fixtures.
The drill does not certify staging behavior.
