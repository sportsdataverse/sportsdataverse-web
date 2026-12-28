import test from "node:test";
import assert from "node:assert/strict";
import {
  approved,
  datedReport,
  example,
  planReports,
} from "../lib/matchupReport.ts";
const cut = Date.parse(example.published);
const archive = approved.parse([
  example,
  { ...example, published: "2026-01-15T13:00:00Z", status: "postponed" },
]);
test("as-of content, sources and opponent", () => {
  const preview = datedReport(archive, "example", "home opponent", cut);
  assert.equal(preview?.rows.length, 3);
  assert.equal(preview?.rows[0].team, "Summit");
  assert.deepEqual(
    preview,
    datedReport([...archive].reverse(), "example", "home opponent", cut),
  );
  assert.equal(datedReport(archive, "example", "matchup", cut - 1), null);
  assert.equal(
    datedReport([...archive, example], "example", "matchup", cut),
    null,
  );
});
test("postponement holds later jobs and repeat planning uses the same job IDs", () => {
  const run = () => planReports(archive, "example", "matchup", cut, "09:00");
  assert.deepEqual(
    run().map((s) => s.status),
    ["Preview ready", "Hold · postponed", "Hold · postponed"],
  );
  assert.equal(new Set([...run(), ...run()].map((j) => j.id)).size, 3);
  assert.throws(() =>
    approved.parse([{ ...example, published: "2020-01-01T00:00:00Z" }]),
  );
});
