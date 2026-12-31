import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { quotaReplay } from "../lib/quotaReplay.ts";
import { pilotReadiness } from "../lib/pilotReadiness.ts";

const input = { plan: "scale", used: 300000, quota: 300000, environment: "staging",
  reason: "monthly", observed: 429, replayed: 429,
  evidence: "https://github.com/sportsdataverse/sdv-db/issues/99999999" };

test("Scale exhausts at the exact boundary and supplies only a support result", () => {
  const report = quotaReplay(input);
  assert.deepEqual(report.boundary, { lastAvailable: "available", atQuota: "exhausted" });
  const scope = { audience: "internal", plans: ["scale"], datasets: ["nba-team-stats"] };
  const pilot = pilotReadiness({ scope, support: report.support });
  assert.deepEqual(pilot.gates.filter(g => g.passed).map(g => g.id), ["support"]);
  assert.equal(pilot.pauseInvitations, true);
  assert.equal(quotaReplay({ ...input, used: 300009 }).over, 9);
});

test("separate monthly limits from bursts, local simulations and inconsistent observations", () => {
  for (const patch of [{ reason: "minute" }, { observed: 200 }, { replayed: 503 }, { plan: "pro" },
    { used: 299999 }, { environment: "simulation" }, { evidence: undefined }]) {
    assert.equal(quotaReplay({ ...input, ...patch }).support, null);
  }
  assert.equal(quotaReplay({ ...input, used: 299990 }).remaining, 10);
  for (const patch of [{ name: "person" }, { used: -1 }, { quota: 0 }, { evidence: input.evidence + "?key=private" }]) {
    assert.throws(() => quotaReplay({ ...input, ...patch }));
  }
});

test("CLI omits invalid payloads and paths from diagnostics", () => {
  const result = spawnSync(process.execPath, ["--no-warnings", "--experimental-strip-types",
    "scripts/usage-evidence.mjs", "quota", "docs/pilot-pending.json"], { encoding: "utf8" });
  assert.equal(result.status, 2);
  assert.equal(result.stdout, "");
  assert.doesNotMatch(result.stderr, /pilot-pending|owner|example|stack/);
});
