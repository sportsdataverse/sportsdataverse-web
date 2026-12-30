import assert from "node:assert/strict";
import test from "node:test";
import { teamSeries, seriesCsv } from "../lib/teamSeries.ts";

test("series records and running margins span season boundaries and include playoffs", () => {
  const r = teamSeries({})!;
  assert.deepEqual([r.total.count, r.home.count, r.away.count, r.close.count], [19, 10, 9, 4]);
  assert.deepEqual([r.longest, r.against, r.rows.at(-1)!.run], [4, 2, -2]);
  assert.deepEqual(r.bySeason.map(s => [s.source.year, s.wins, s.losses]), [[2024,4,1],[2025,6,4],[2026,1,3]]);
  for (const [i, row] of r.rows.entries()) {
    assert.equal(row.wins + row.losses + row.ties, i + 1);
    assert.equal(row.net, (r.rows[i-1]?.net ?? 0) + row.scored - row.allowed);
  }
  assert.equal(r.rows.at(-1)!.net, 65);
  assert.equal(new Set(r.rows.map(g => g.ref)).size, r.total.count);
});

test("filter dates and designation before applying the last N limit, then swap the same meetings", () => {
  const r = teamSeries({ side: "Home", last: "5" })!;
  assert.equal(r.available, 10);
  assert.deepEqual(r.rows.map(g => g.net), [-3, -4, 21, 27, 5]);
  const other = teamSeries(r.swap)!;
  assert.equal(other.filters.side, "Away");
  assert.deepEqual(other.rows.map(g => [g.ref,g.margin,g.run]), r.rows.map(g => [g.ref,-g.margin,-g.run]));
  assert.deepEqual(teamSeries(other.swap)!.filters, r.filters);
  const exact = teamSeries({ from: "2025-05-05", through: "2025-05-05" })!;
  assert.deepEqual(exact.rows.map(g => [g.date,g.margin,g.run]), [["2025-05-05",-3,-1]]);
});

test("empty summers, repeated and malformed parameters never fall back to unrelated downloads", () => {
  const empty = teamSeries({ from: "2025-07-01", through: "2025-08-01" })!;
  assert.equal(empty.total.margin, null);
  assert.equal(seriesCsv(empty.query()), null);
  for (const bad of ["from=2025-02-30","through=2100-01-01","from=2026-01-01&through=2025-01-01","from=",
    "other=BOS","team=bos","team=NY&team=BOS","last=05","side=all"]) {
    const params = new URLSearchParams(bad);
    assert.equal(teamSeries(params), null);
    assert.equal(seriesCsv(params), null);
  }
  assert.equal(teamSeries({ side: ["Home","Home"] }), null);
  assert.equal(seriesCsv(new URLSearchParams("detail=seasons&detail=seasons")), null);
  assert.equal(seriesCsv(new URLSearchParams("detail=bogus")), null);
});

test("season and game exports preserve filters, record links and the correct source release", () => {
  const r = teamSeries({ last: "5" })!;
  const games = seriesCsv(r.query())!.split("\r\n");
  assert.equal(games.length, 6);
  for (const [i, row] of r.rows.entries()) {
    assert.ok(games[i+1].includes("record=" + row.ref));
    assert.ok(games[i+1].includes("last=5"));
    assert.ok(games[i+1].includes(r.bySeason.find(s => s.source.year === row.season)!.source.sha256));
  }
  const seasons = seriesCsv(r.query({ detail: "seasons" }))!.split("\r\n");
  assert.equal(seasons.length, 4);
  assert.ok(seasons[1].includes('"2024","0","0","0","0","0","0",""'));
});
