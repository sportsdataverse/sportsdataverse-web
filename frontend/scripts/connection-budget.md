# Review connection scenarios locally

From frontend, run `node --experimental-strip-types scripts/connection-budget.mjs assumptions.json` (Node 24). Synthetic example:

```json
{
  "minutes": 30, "members": 3, "limit": 500, "warning": 400, "reserve": 20,
  "production": {"clients": 40, "overlappingClients": 5},
  "preview": {"clients": 5, "overlappingClients": 0},
  "api": {"clients": 2, "overlappingClients": 0, "pool": 10, "monitoring": 2},
  "worker": {"clients": 0, "overlappingClients": 0, "pool": 5, "monitoring": 2}
}
```

Use an observed peak client count per role over the same window, plus the extra concurrent clients from the other deployment. Count clients, not requests or users. Use zero only for confirmed absent roles. Supply the highest effective pool and monitor counts across both versions. Web defaults to the repository pool default plus two possible Node monitoring sockets per member. Set the actual web pool if overridden. Reserve extra sockets per member for other consumers. Use the lowest actual absolute warning and limit across members. No identifiers, URIs or traffic logs.

The conservative estimate assumes every client fills its pool on the busiest member. Compare that member to its own threshold. Only monitor totals span members. Additional client counts apply independently. Draining models the larger deployment running alone. Isolation removes preview demand from this cluster only. Smaller pools may increase queue time. Test one change at comparable load, checking waits, failures and per-member peaks before wider use.

Exit 0 invites review, 1 holds at either boundary and 2 rejects input. This does not measure usage, establish recovery or change configuration. Use the recovery and pilot tools with actual observations before closing an incident.
