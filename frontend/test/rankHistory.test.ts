import test from "node:test";
import assert from "node:assert/strict";
import { historyCsv, rankHistory } from "../lib/rankHistory.ts";
import { standings } from "../lib/standings.ts";

const sample = { team: "MIA", sample: "Away", through: "2025-03-14", min: "10", cadence: "Month ends" };
test("cumulative month ends include partial months and first qualifying rank has no movement", () => {
  const h = rankHistory(sample)!;
  assert.deepEqual(h.rows.map(r => r.change), [null, null, null, 2, -3, 1]);
  assert.deepEqual(h.current.tied, ["DAL"]);
  assert.equal(h.current.date, sample.through);
  assert.equal(h.best?.date, "2025-01-31");
  assert.equal(h.worst?.date, "2025-02-28");
  assert.equal(h.drop?.change, -3);
  assert.equal(h.gain?.change, 2);
  for (const r of h.rows) {
    const direct = standings({ ...sample, through: r.date })!;
    assert.equal(r.rank, direct.selected?.rank ?? null);
    assert.equal(r.eligible, direct.rows.length);
  }
});

test("switching dates changes the drilldown without changing the population", () => {
  const h = rankHistory(sample)!;
  const prior = rankHistory(h.query(h.prior.date))!;
  assert.equal(prior.next.date, h.current.date);
  assert.equal(prior.current.rank, 19);
  assert.equal(prior.rows.length, h.rows.length);
  assert.equal(prior.recent.at(-1)?.date, prior.current.date);
  assert.ok(prior.results.every(g => g.date === prior.current.date));
});

test("matching team dates exclude idle dates and preserve cumulative record", () => {
  const h = rankHistory({ ...sample, cadence: "Team dates" })!;
  assert.equal(h.current.date, "2025-03-05");
  assert.equal(h.rows.length, 34);
  assert.ok(h.rows.every(r => r.played));
  assert.equal(h.current.team.count, h.report.focus.count);
  assert.equal(h.results.length, 1);
  assert.equal(rankHistory(sample)?.results.length, 0);
});

test("unranked and empty windows remain distinguishable", () => {
  const h = rankHistory({ team: "MIA", through: "2024-10-22", min: "82" })!;
  assert.equal(h.rows.length, 1);
  assert.equal(h.ranked.length, 0);
  assert.equal(h.current.rank, null);
  assert.equal(h.best, undefined);
  const empty = new URLSearchParams({ team: "MIA", through: "2024-10-22", cadence: "Team dates" });
  assert.equal(rankHistory(empty)?.rows.length, 0);
  assert.equal(historyCsv(empty), null);
});

test("query validation rejects ambiguous or stale selections and exports a link per date", () => {
  const h = rankHistory(sample)!;
  const csv = historyCsv(h.query("2025-02-28"))!;
  assert.equal(csv.trim().split(/\r?\n/).length, h.rows.length + 1);
  assert.ok(csv.includes("at=2025-01-31#results"));
  assert.ok(csv.includes(h.report.source.sha256));
  for (const s of ["team=A", "team=MIA&team=BOS", "at=2025-01-01&at=", "through=2025-02-29", "cadence=bad", "detail=rows"]) {
    assert.equal(historyCsv(new URLSearchParams(s)), null);
  }
  assert.equal(rankHistory({ ...sample, at: "2025-03-03" }), null);
});
