# Check usage before a pilot

Run from the frontend directory on Node 24. Use only de-identified counters. Never capture request bodies, keys, account handles, or raw log lines. The examples below have no evidence links and deliberately exit 1. The checks stay local and issue no requests.

## Compare a meter with a second instrument

`node --experimental-strip-types scripts/usage-evidence.mjs meter sample.json`

```json
{
  "start": "2026-01-01T00:00:00Z",
  "intervalSeconds": 60,
  "intervals": 1,
  "independentSource": "gateway",
  "meter": [{ "end": "2026-01-01T00:01:00Z", "charged": 7 }],
  "independent": [{ "end": "2026-01-01T00:01:00Z", "attempts": 9, "unbilled": 2 }]
}
```

Select a single account and plan consistently at both instruments before removing identifiers. Compare UTC intervals inclusive of start and exclusive of end. Use the gateway or a client that counts every attempt including retries. Count only documented nonbillable attempts as unbilled. Use interval increments in calls, never a running total. A positive difference means more calls were charged than independently counted. Opposing differences do not cancel. Report zero explicitly. Gaps suppress totals.

## Recheck a monthly limit

`node --experimental-strip-types scripts/usage-evidence.mjs quota sample.json`

```json
{
  "plan": "scale", "environment": "simulation", "reason": "monthly",
  "used": 300000, "quota": 300000, "observed": 429, "replayed": 429
}
```

Use the staging workspace's actual allowance and two separate HTTP observations. Only Developer (pro), Scale (scale) and Live (team) are modeled. Use reason minute for a burst denial or unknown when the cause is uncertain. A simulation cannot supply the second observation.

## Review the result

For verified staging runs, add an evidence field containing a permitted GitHub result link. The tool does not open or authenticate it. Inspect the result and confirm scope and dates before transferring a non-null usage or support field into the corresponding pilot input. Run [the decision check](pilot-decision.md) again after changes. Exit 0 indicates a consistent linked sample, 1 an unresolved check, and 2 invalid input. The limit is 512 KiB and at most 1,500 intervals.
