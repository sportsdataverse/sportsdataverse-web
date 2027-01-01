# Check Atlas connections after a deployment

Use read-only monitoring data. Export only aggregate bucket maxima, with stable server order. Label consumers by service class after checking each deployment's database binding. Never copy hostnames, request paths, connection strings or client identifiers into the input.

Run `node scripts/atlas-recovery.mjs < summary.json` from frontend. The example is synthetic. Replace the sample with the actual warning threshold in connections per server, the UTC deployment success time, the notification timestamps and synchronized traffic counts. An absent threshold must be null. Omit missing buckets entirely. Each timestamp is the exclusive end of a bucket, in whole UTC seconds.

```json
{
  "rollout":"2020-01-01T12:00:00Z",
  "alerts":["2020-01-01T11:56:00Z"],
  "servers":2,
  "intervalSeconds":300,
  "threshold":{"value":100,"unit":"connections"},
  "consumers":["web","api","worker","preview","other","unknown"],
  "buckets":[
    {"end":"2020-01-01T12:00:00Z","maxima":[102,95],"production":120,"preview":0},
    {"end":"2020-01-01T12:05:00Z","maxima":[80,73],"production":118,"preview":0}
  ]
}
```

Use the same request sources and interval on both sides. The script compares adjacent equal-length windows, discards buckets spanning the rollout and withholds peak deltas for gaps or a traffic shift above 10% in either environment. The quiet delta compares the last active bucket with the latest consecutive zero-request bucket. Other clients can still hold connections.

The default review rule requires 30 uninterrupted minutes strictly below the configured threshold on every server, comparable traffic and a final bucket within two sample intervals. Inspect gaps and shared consumers manually before declaring recovery. Cross-check the application checkout and retirement report in [pool-signals.md](pool-signals.md). No command in this workflow restarts the application or modifies Atlas.

## Interpreting a candidate

Compare the latest complete window against an equal baseline immediately before rollout. Both must contain at least 30 minutes of samples. An earlier traffic mismatch withholds the adjacent peak change but does not disqualify matched recent traffic. The latest window must start at or after the last supplied alert. An empty or unknown consumer inventory, a missing bucket anywhere in the supplied series, a stale reading, or traffic outside the tolerance keeps the result open. Include the full alert history for the comparison and use the same ordered servers throughout. A negative or zero value in headroom means that server reached or exceeded the warning level in the latest window. An empty list of blockers only qualifies the measurements for manual review. Confirm the monitoring source, threshold and application pool behavior separately. No automatic clearance or configuration change occurs.
