import assert from "node:assert/strict";
import test from "node:test";
import { teamRematches, rematchesCsv } from "../lib/teamRematches.ts";

test("each return belongs to one pattern and both signed changes reconstruct the margin swing", () => {
  const report = teamRematches({})!;
  const ids = new Set<string>();
  for (const group of report.comparison) {
    const detail = teamRematches(report.query({ pattern: group.pattern }))!;
    assert.equal(detail.rows.length, group.returns.count);
    assert.deepEqual(detail.comparison, report.comparison);
    for (const row of detail.rows) {
      assert.equal(row.scoring, row.game.scored - row.before.scored);
      assert.equal(row.prevention, row.before.allowed - row.game.allowed);
      assert.equal(row.swing, row.scoring + row.prevention);
      assert.equal(row.scoring > 0, ["Both","Scored more only"].includes(group.pattern));
      assert.equal(row.prevention > 0, ["Both","Allowed fewer only"].includes(group.pattern));
      ids.add(row.game.ref);
    }
  }
  assert.equal(ids.size, report.rows.length);
});

test("absolute threshold is inclusive in both directions and medians use matching pairs", () => {
  const r = teamRematches({ movement: "10", outcome: "Win", order: "Largest movement" })!;
  assert.equal(r.rows.length, 28);
  assert.equal(r.rows[0].swing, 51);
  assert.equal(r.comparison.find(g => g.pattern === "Both")!.median, 28.5);
  assert.equal(r.comparison.find(g => g.pattern === "Neither")!.median, -14);
  const base = teamRematches({})!.rows.filter(x => x.outcome === "Win" && Math.abs(x.swing) >= 10);
  assert.deepEqual(r.rows.map(x => Math.abs(x.swing)), base.map(x => Math.abs(x.swing)).sort((a,b) => b-a));
});

test("pattern export offers alternative selections even when a chosen group is empty", () => {
  const r = teamRematches({ prior: "Loss", outcome: "Win", pattern: "Neither" })!;
  assert.equal(r.rows.length, 0);
  assert.equal(r.total.median, null);
  assert.equal(rematchesCsv(r.query()), null);
  const summary = rematchesCsv(r.query({ detail: "patterns" }))!.split("\r\n");
  assert.equal(summary.length, 1 + r.comparison.length);
  assert.ok(summary[1].includes("#pairs") && summary[1].includes(r.source.sha256));
  assert.match(summary[1], /outcome=Win&pattern=All/);
  for (const q of ["outcome=X", "pattern=Both&pattern=Both", "movement=-5", "movement=1&movement=5", "detail=patterns&detail=patterns"]) {
    assert.equal(rematchesCsv(new URLSearchParams(q)), null);
  }
});
