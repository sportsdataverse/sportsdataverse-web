import test from "node:test";
import assert from "node:assert/strict";
import { assets, previewSql } from "../lib/publicSql.ts";
import { lookup, lookupFilters } from "../lib/publicLookup.ts";
import { sqlExampleLink, sqlStart } from "../lib/sqlExamples.ts";
import { compareRows, measures, sampleNote, sqlTeams, teamExample, teamGames } from "../lib/sqlTeams.ts";

test("comparison links preserve team order, measure and exact file without sending editor text", () => {
  for (const { file } of assets) for (const { id, stat } of measures) {
    const sample = teamExample(id, "MIA", "BOS")!;
    assert.ok(previewSql(sample.sql).includes("stat_name = '" + stat + "'"));
    assert.match(sample.sql, /team_abbreviation IN \('MIA', 'BOS'\)/);
    const path = sqlExampleLink(file, sample.sql, sample);
    assert.equal(path, "/data/sql?file=" + file + "&example=" + id + "&team=MIA&opponent=BOS");
    assert.deepEqual(sqlStart(file, id, "MIA", "BOS"), { example: sample, invalid: false, file });
    assert.equal(sqlExampleLink(file, sample.sql + " LIMIT 1", sample), null);
  }
});

test("only different listed teams, supported measures and named files build comparisons", () => {
  for (const start of [
    sqlStart("2025.csv", "rebounds", "BOS", "BOS"),
    sqlStart("2025.csv", "fields", "BOS", "MIA"),
    sqlStart("2025.csv", undefined, "BOS", "MIA"),
    sqlStart("2025.csv", "scoring", "BOS"),
    sqlStart("2025.csv", "scoring", undefined, "MIA"),
    sqlStart("2025.csv", "assists", ["MIA", "NY"], "BOS"),
    sqlStart("2025.csv", "scoring", "MIA", "BOS' OR 1=1"),
    sqlStart("2027.csv", "scoring", "MIA", "BOS"),
    sqlStart(undefined, "scoring", "MIA", "BOS"),
  ]) assert.deepEqual(start, { ...sqlStart(), invalid: true });
});

test("all 30 listed teams have exact NBA games in each selectable season", () => {
  assert.equal(new Set(sqlTeams.map(t => t.code)).size, 30);
  assert.equal(new Set(sqlTeams.map(t => t.name)).size, 30);
  for (const file of ["2024.csv", "2025.parquet", "2026.csv"]) for (const { name } of sqlTeams) {
    const url = new URL(teamGames(file, name), "https://example.test");
    assert.equal(url.pathname, "/data/lookup");
    assert.equal(url.searchParams.get("exact"), "1");
    const matches = lookup(lookupFilters(url.searchParams));
    assert.ok(matches.length > 0);
    assert.ok(matches.every(g => g.league === "NBA" && g.kind === "Game" &&
      String(g.season) === file.slice(0, 4) && g.teams.includes(name)));
  }
  const games = teamGames("2025.csv", "Boston Celtics", "Miami Heat");
  assert.equal(new URL(games, "https://example.test").searchParams.get("opponent"), "Miami Heat");
});

test("compare by team code, preserve ties, and report unavailable or ambiguous values", () => {
  const pair = teamExample("rebounds", "HOU", "UTAH")!.pair;
  const a = { team: "HOU", rebounds: 3727 };
  const b = { team: "UTAH", rebounds: 3727 };
  assert.equal(compareRows(pair, [b, a]), "Total rebounds · HOU and UTAH tied at 3727.");
  assert.equal(compareRows(pair, [a, { ...b, rebounds: 3729 }]), "Total rebounds · UTAH leads HOU by 2.");
  for (const rows of [[], [a], [a, a], [a, b, b], [a, { ...b, rebounds: null }], [a, { ...b, rebounds: NaN }]]) {
    assert.match(compareRows(pair, rows), /needs one reported value/);
  }
  for (const { id, column, name, digits } of measures.slice(1)) {
    const selected = teamExample(id, "BOS", "MIA")!.pair;
    const result = compareRows(selected, [{ team: "MIA", [column]: 2 }, { team: "BOS", [column]: 2.00001 }]);
    assert.equal(result, name + " · BOS leads MIA by less than " + 10 ** -digits + ".");
  }
});

test("only 2026 has mixed game counts, identical across the two pinned formats", () => {
  for (const { code } of sqlTeams) {
    const note = sampleNote("2026.csv", code, "BOS");
    assert.equal(note, sampleNote("2026.parquet", code, "BOS"));
    assert.ok(note.includes("· " + code + " ") && note.includes("· BOS 7."));
    assert.equal(sampleNote("2025.csv", code, "MIA"), "");
    assert.equal(sampleNote("2024.parquet", code, "MIA"), "");
  }
  assert.match(sampleNote("2026.csv", "BOS", "MIA"), /BOS 7 · MIA 82.*may not be comparable/);
  assert.match(sampleNote("2026.parquet", "PHX", "CLE"), /PHX 4 · CLE 18/);
  assert.match(sampleNote("2026.csv", "BOS", "ORL"), /BOS 7 · ORL 7/);
});
