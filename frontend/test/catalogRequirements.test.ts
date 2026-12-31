import assert from "node:assert/strict";
import test from "node:test";
import { overlap, requirements, requirementsCsv } from "../lib/catalogRequirements.ts";
import { parsePlan, planFile } from "../lib/releasePlan.ts";
import { releases } from "../lib/publicQuality.ts";

test("bounds contain actual intersections for every three-field mask on four rows", () => {
  const masks = Array.from({ length: 16 }, (_, i) => i);
  const count = (mask: number) => mask.toString(2).replaceAll("0", "").length;
  for (const x of masks) for (const y of masks) for (const z of masks) {
    const range = overlap(4, [x,y,z].map(count), 2)!;
    const actual = count(x & y & z);
    assert.ok(actual >= range.lower && actual <= range.upper);
    if (range.status === "Meets target") assert.ok(actual >= 2);
    if (range.status === "Too few rows") assert.ok(actual < 2);
  }
});

test("missing or impossible measurements never mean zero", () => {
  for (const counts of [[], [null], [6], [-1], [1.5], [NaN]]) assert.equal(overlap(5, counts, 1), null);
  assert.deepEqual(overlap(5, [0], 2), { lower:0, upper:0, shortfall:2, status:"Too few rows" });
});

test("repeated, empty and out-of-range filters cannot widen a request", () => {
  for (const q of ["req=", "req=season&req=season", "req=other", "league=MBB", "req=season&season=1",
    "req=season&minimum=0", "req=season&minimum=1e2", "req=season&mode=wrong", "req=season&league=NBA&league=NBA",
    "req=season&detail=fields&detail=fields"]) assert.equal(requirementsCsv(new URLSearchParams(q)), null);
  assert.deepEqual(requirements({req:"season",league:"MBB",season:"2026"})?.rows, []);
});

test("planner includes only guaranteed matches, in archive order", () => {
  const report = requirements({})!;
  const files = new URL(report.plan!.link).searchParams.get("files")!;
  assert.deepEqual(parsePlan(files, releases.map(planFile)), ["nba-rosters.2026", "nba-rosters.2025", "mbb-rosters.2025"]);
  assert.equal(report.rows.length, 9);
  assert.equal(report.rows.filter(r => r.status === "Missing fields").length, 6);
  const q = { req: [...report.requested].reverse(), minimum:"15208" };
  const uncertain = requirements(q)!;
  assert.equal(uncertain.plan, null);
  assert.deepEqual(uncertain.rows[0].range, { lower:15207, upper:15209, shortfall:0, status:"Check overlap" });
  assert.equal(requirements({...q,minimum:"15207"})!.plan!.selected.length, 1);
  assert.equal(requirements({...q,minimum:"15210"})!.rows[0].range!.shortfall, 1);
});

test("final numeric counts can change the decision", () => {
  const params = { req:["home_score","away_score"], season:"2025", minimum:"1329" };
  assert.equal(requirements(params)!.rows[0].status, "Too few rows");
  assert.equal(requirements({...params,mode:"recorded"})!.rows[0].status, "Meets target");
});

test("release and field downloads preserve scope, audit and digest", () => {
  const report = requirements({})!;
  const q = new URL(report.path, "https://example.com").searchParams;
  const summary = requirementsCsv(q)!;
  assert.equal(summary.split("\r\n").length, 10);
  assert.ok(summary.includes(report.rows[0].file.sha256));
  q.set("detail","fields");
  const detailed = requirementsCsv(q)!;
  assert.equal(detailed.split("\r\n").length, 19);
  assert.ok(detailed.includes(report.rows[0].details[0].audit!));
});
