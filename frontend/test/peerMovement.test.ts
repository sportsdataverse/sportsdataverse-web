import test from "node:test";
import assert from "node:assert/strict";
import { peerMovement } from "../lib/peerMovement.ts";
import { benchmarks, metrics, samples } from "../lib/teamBenchmarks.ts";

test("distinguishes membership effects from value changes, ties and median crossings", () => {
  const year = (year: number, a: number, b: number, transient: number[]) => {
    const rows = [{ code: "A", value: a }, { code: "B", value: b }];
    return { year, rows, median: (a + b) / 2, league: [
      ...rows, ...transient.map((value,i) => ({ code: year + "-" + i, value })),
    ] };
  };
  const series = [year(1, 8, 8, [12, 13]), year(2, 9, 10, []), year(3, 11, 8, [12])];
  const [first, second] = peerMovement(series, "A", false);
  assert.equal(first.league!.gain, 1);
  assert.equal(first.erased, true);
  assert.equal(first.fixed!.gain, -1);
  assert.deepEqual(first.fixed!.untied, ["B"]);
  assert.deepEqual(first.league!.exits, ["1-0", "1-1"]);
  assert.equal(first.league!.raw, 1);
  assert.equal(first.league!.adjusted, 1.75);
  assert.deepEqual(second.league!.entries, ["3-0"]);
  assert.deepEqual(second.league!.passed, ["B"]);
  assert.equal(second.crossing, "Moved above");
  assert.equal(peerMovement(series, "3-0", true)[1].league, null);
  assert.deepEqual(peerMovement(series.toReversed(), "A", true)[1].league?.tied, ["B"]);
});

test("movement components reproduce competition rank changes for each measure, cutoff and eligible team", () => {
  for (const [metric] of metrics) for (const min of samples) {
    const years = ["2024", "2025", "2026"].map(season => benchmarks({ season, metric, min })!);
    const series = years.map(y => ({
      year: y.year, league: y.rows, median: y.median,
      rows: y.rows.filter(t => years.every(yr => yr.rows.some(peer => peer.code === t.code))),
    }));
    for (const t of years[0].rows) {
      const moves = peerMovement(series, t.code, metric === "avgTurnovers");
      for (const [i, step] of moves.entries()) {
        const rank = (index: number) => years[index].rows.find(v => v.code === t.code)?.rank;
        if (rank(i) && rank(i + 1)) assert.equal(step.league?.gain, rank(i)! - rank(i + 1)!);
        for (const m of [step.league, step.fixed]) if (m) {
          assert.equal(m.gain, m.exits.length + m.passed.length - m.entries.length - m.lost.length);
        }
      }
    }
  }
});
