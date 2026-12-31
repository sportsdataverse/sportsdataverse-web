import assert from "node:assert/strict";
import test from "node:test";
import { teamWeights, weightSteps, weightsDownload } from "../lib/teamWeights.ts";

test("each proposed step reproduces the full ranking with one signed weight adjustment", () => {
  for (const season of ["2024", "2025", "2026"]) {
    const base = teamWeights({ season, team: "MIA", avgPoints:"5", avgTurnovers:"-3", fieldGoalPct:"1" })!;
    const steps = weightSteps(base);
    assert.equal(steps.length, 4);
    for (const [i,s] of steps.entries()) {
      assert.equal(Math.abs(s.next - s.weight), 1);
      assert.equal(Math.sign(s.next), Math.sign(s.weight));
      assert.ok(!i || s.moved <= steps[i-1].moved);
      const url = new URL(s.url, "https://example.org");
      const next = teamWeights(Object.fromEntries(url.searchParams))!;
      assert.equal(s.rank, next.selected!.rank);
      assert.equal(s.score, next.selected!.score);
      assert.equal(s.change, base.selected!.rank - s.rank);
      assert.equal(s.moved, base.rows.filter(r => next.rows.find(t => t.code === r.code)!.rank !== r.rank).length);
      assert.deepEqual(s.leaders.sort(), next.rows.filter(r => r.rank === 1).map(r => r.code).sort());
    }
  }
});

test("a single active weight can scale without creating new ranks or all-zero exports", () => {
  const [s] = weightSteps(teamWeights({ avgTurnovers:"-1" })!);
  assert.equal(s.next, -2);
  assert.equal(s.moved, 0);
  for (const q of ["detail=no", "detail=steps&detail=steps", "season=2026&detail=steps"])
    assert.equal(weightsDownload(new URLSearchParams(q)), null);
  const csv = weightsDownload(new URLSearchParams("detail=steps&avgTurnovers=-1"))!.data;
  assert.equal(csv.split("\r\n").length, 2);
  assert.match(csv, /"avgTurnovers","-1","-2"/);
});
