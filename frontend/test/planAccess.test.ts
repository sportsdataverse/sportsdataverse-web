import assert from "node:assert/strict";
import test from "node:test";
import { projectionPost } from "../lib/projectionReport.ts";
import { transferPost } from "../lib/transferReport.ts";
import type { WorkspaceDeps } from "../lib/workspace.ts";

const tiers = [
  "free",
  "academic",
  "plus",
  "pro",
  "scale",
  "team",
  "commercial",
];
const request = (body: object) =>
  new Request("https://example.test", {
    method: "POST",
    body: JSON.stringify({ league: "mbb", season: 2026, ...body }),
  });

for (const source of [
  {
    feature: "transfer_portal",
    table: "portal_entries",
    run: (deps: WorkspaceDeps) =>
      transferPost(request({ view: "portal" }), deps, {}),
  },
  {
    feature: "player_projections",
    table: "preseason_outlook",
    run: (deps: WorkspaceDeps) => projectionPost(request({}), deps),
  },
]) {
  test(
    source.feature +
      " rechecks owner, paid tier, entitlement and table on each run",
    async () => {
      for (const tier of tiers) {
        const calls: string[] = [];
        const account = {
          owner: "a",
          tier,
          metered: true,
          features: [source.feature],
        };
        let tables = [source.table];
        const deps: WorkspaceDeps = {
          enabled: true,
          owner: async () => "a",
          send: async ({ path, owner }) => {
            assert.equal(owner, "a");
            calls.push(path);
            if (path.endsWith("/usage")) return Response.json(account);
            if (path.endsWith("/tables")) return Response.json({ tables });
            return Response.json({ data: [] });
          },
        };
        async function check(status: number, expected: string[]) {
          const response = await source.run(deps);
          assert.equal(response.status, status, tier);
          assert.equal(
            response.headers.get("cache-control"),
            "private, no-store",
          );
          assert.deepEqual(
            calls.splice(0).map((path) => path.split("?")[0]),
            expected,
          );
        }
        const usage = "/v1/me/usage",
          catalog = "/v1/me/workspace/mbb/tables";
        if (["free", "academic"].includes(tier)) {
          await check(403, [usage]);
          continue;
        }
        await check(200, [
          usage,
          catalog,
          "/v1/me/workspace/query/mbb/" + source.table,
        ]);
        tables = [];
        await check(404, [usage, catalog]);
        account.features = [];
        await check(403, [usage]);
        account.features = [source.feature];
        account.owner = "other";
        await check(403, [usage]);
        deps.enabled = false;
        await check(404, []);
      }
    },
  );
}
