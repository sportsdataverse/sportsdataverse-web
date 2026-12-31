import assert from "node:assert/strict";
import test from "node:test";
import { pilotReadiness } from "../lib/pilotReadiness.ts";
import { pilotCapacity } from "../scripts/pilot-capacity.mjs";

const now = Date.UTC(2026, 0, 3);
const at = (i: number) => new Date(now + i * 300000).toISOString().slice(0, 19) + "Z";
const input = {
  rollout: at(-6), alerts: [at(-7)], consumers: ["web"], limit: 100, servers: 2,
  evidence: "https://github.com/sportsdataverse/sdv-db/issues/99999999",
  threshold: { value: 80, unit: "connections" }, intervalSeconds: 300,
  buckets: Array.from({ length: 12 }, (_, i) => ({
    end: at(-i), pilot: i < 6 ? 3 : 0, production: i < 6 ? 110 : 100,
    preview: 0, maxima: [i < 6 ? 40 : 90, 30 + i],
  })),
};
test("complete samples pass only the capacity section of an offline pilot review", () => {
  const report = pilotCapacity(input, now);
  assert.deepEqual(report.reasons, []);
  assert.equal(report.servers[1].toWarning, 45);
  const scope = { audience: "internal", plans: ["scale"], datasets: ["nba-schedule"] };
  const result = pilotReadiness({ scope, capacity: report.capacity }, now);
  assert.deepEqual(result.gates.filter(g => g.passed).map(g => g.id), ["capacity"]);
  assert.ok(result.pauseInvitations);
});
test("an alert during or after the sample, unknown load or incomplete evidence blocks handoff", () => {
  const noPilot = input.buckets.map(b => ({ ...b, pilot: 0 }));
  for (const patch of [{ alerts: [at(-1)] }, { alerts: [at(1)] }, { threshold: null },
    { consumers: ["unknown"] }, { buckets: noPilot }, { evidence: undefined },
    { threshold: { value: 40, unit: "connections" } }, { buckets: input.buckets.slice(0, 9) }]) {
    const result = pilotCapacity({ ...input, ...patch }, now + 300000);
    assert.equal(result.status, "HOLD");
    assert.equal(result.capacity, null);
  }
  assert.equal(pilotCapacity(input, now + 601000).status, "HOLD");
});
