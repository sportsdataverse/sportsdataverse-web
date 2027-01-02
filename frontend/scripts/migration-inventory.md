# Website inventory and migration review

Run the offline checks from frontend with Node 24.

```sh
node --test test/migrationInventory.test.mjs test/atlasWindow.test.mjs test/migrationCheck.test.ts
```

## Source inventory

The module exports inventory(db). It has no credential lookup, network setup or application entry point. After separate authorization, a trusted operator can supply a read-only Mongo database handle restricted to the intended source. Verify list and count permissions first. Inventory makes sequential counts for known collections and one grouped bookmark check. Each operation has a five-second server budget. Schedule off peak, observe resource headroom and stop if conditions change. Mongo can still scan a whole collection. Hidden sources cannot be discovered reliably with insufficient permissions.

The output includes only fixed collection labels, counts and holds. Absent or inaccessible counts are null. Investigate any unknown collections locally. Resolve malformed owners before trusting distinct owners or overflow. A count above the display cap records how many saves a per-owner first-page listing would miss. The source grouping checks spelling and does not confirm account ownership. No saved SQL is executed. Use an independent identity map, stable snapshot and ordered delta stream for an actual copy. Matching totals alone cannot establish parity.

## Review without customer data

Use the sample() builder in test/migrationInventory.test.mjs as the shape for redacted evidence. Use real observation times for a future authorized check. Pipe that JSON to node scripts/migration-review.mjs. Exit codes are 0 for human review, 2 for a hold, 1 for invalid inputs. Neither copy nor traffic is authorized.

- atlas.metrics follows atlas-recovery.md. Include the full triggered alert history for the window, ordered member maxima, warning threshold and synchronized request counts. Require zero open alerts and independently verified retirement of the old application pools.
- atlas.budget follows connection-budget.mjs. Include every pool, its monitoring sockets, operating reserve and overlapping clients. The warning must match the chart. Production web maps to web in the measured consumer list. A missing client group or unmatched budget holds review.
- bindings.rows covers production, preview and development. Assign consistent integer ordinals from protected provider metadata. Do not infer different databases or roles from different variable labels. Include each production source binding in scopes, including branch-specific and inherited overrides. Record a denied read or write only after a separate isolated permission check. Never test writes against real customer data.
- restore follows migration-check.md. Rehearse with an independent backup, including a deletion after the backup and a new save. Compare restored content and timestamps precisely before resuming reads.

These checks assess the supplied evidence. They cannot validate its provenance or complete administrative visibility. Keep any hosted deployment separate from rehearsal credentials and schemas.
