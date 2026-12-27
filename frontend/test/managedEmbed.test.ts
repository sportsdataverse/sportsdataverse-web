import test from "node:test";
import assert from "node:assert/strict";
import { publicCharts } from "../lib/publicCharts.ts";
import { managedEmbed, type EmbedStore } from "../lib/managedEmbed.ts";
import { renderEmbed } from "../lib/renderEmbed.ts";

const params = { id: "a6fa6443-3c35-4c38-a865-cbfa358a2231", version: "2" };
const origin = "https://partner.example";
const chart = publicCharts[1];
const grant = {
  id: params.id, version: 2, active: true, tier: "commercial", organization: "partner",
  startsAt: new Date(0), endsAt: new Date("2100-01-01"), origins: [origin],
  redistributionApproved: true, chart: chart.id, digest: chart.source.digest,
  fields: ["season", "team_abbreviation", "stat_name", "value"],
  brand: "Team analytics", palette: "green" as const,
};
const request = (site = origin, proof = true) => new Request("https://example.org/image", {
  headers: { origin: site, authorization: proof ? "Bearer " + "x".repeat(43) : "" },
});

test("managed images require an approved origin and fresh proof, with version diagnostics", async () => {
  const statuses: string[] = [];
  let consumed = false;
  const store: EmbedStore = {
    authorize: async (scope, digest) => {
      assert.deepEqual(scope, {id: params.id, version: 2, origin});
      if (!digest) return grant;
      assert.match(digest, /^[0-9a-f]{64}$/);
      if (consumed) return null;
      consumed = true;
      return grant;
    },
    record: async (_, status) => { statuses.push(status); },
  };
  const options = new Request("https://example.org/image", {
    method: "OPTIONS", headers: {origin, "Access-Control-Request-Method": "GET"},
  });
  assert.equal((await managedEmbed(options, params, store)).status, 204);
  assert.equal((await managedEmbed(request(), params)).status, 404);
  assert.equal((await managedEmbed(request(origin, false), params, store)).status, 404);
  const response = await managedEmbed(request(), params, store);
  assert.equal(response.headers.get("access-control-allow-origin"), origin);
  assert.equal(response.headers.get("content-type"), "image/png");
  assert.match(response.headers.get("cache-control")!, /no-store/);
  const image = new Uint8Array(await response.arrayBuffer());
  assert.deepEqual(image, await renderEmbed(chart, grant));
  assert.notDeepEqual(image, await renderEmbed(chart));
  assert.equal((await managedEmbed(request(), params, store)).status, 404);
  assert.deepEqual(statuses, ["served", "denied"]);
});

test("revocation, field, source, version and domain checks fail closed", async () => {
  for (const patch of [{ active: false }, { origins: [origin + ".bad"] }, { version: 1 }, { fields: ["season"] },
    { tier: "team" }, { redistributionApproved: false }, { endsAt: new Date(0) }, { chart: "private" },
    { digest: "wrong" }, { brand: "<script>" }, { palette: "url(other)" }]) {
    const response = await managedEmbed(request(), params, {
      authorize: async () => ({ ...grant, ...patch }), record: async () => {},
    });
    assert.equal(response.status, 404);
    assert.equal(response.headers.get("access-control-allow-origin"), null);
    assert.equal(await response.text(), "");
  }
});
