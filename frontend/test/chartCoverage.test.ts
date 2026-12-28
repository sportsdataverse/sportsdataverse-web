import assert from "node:assert/strict";
import test from "node:test";
import {
  axes, chartCoverage, chartPoints, chartSchema, chartSummary, chartSvg, inspectPairs, repeatedX, trendConflicts,
} from "../lib/chartStudio.ts";
import { initialQuery, type Row } from "../lib/workspaceQuery.ts";

const rows: Row[] = [
  { a: 1 },
  { b: 3, c: 1, season: 2024 },
  { b: "3", c: 2, season: "2024" },
  { b: 3, c: 4, season: 2025 },
  { b: "", c: 5, season: 2025 },
  { b: 1, c: 9 },
];

test("sparse axes start with the first co-occurring pair and retain all eligible fields", () => {
  assert.deepEqual(axes(rows), ["b", "c", "a", "season"]);
  assert.deepEqual(axes([{ first: 1 }, { later: "2" }]), ["first", "later"]);
  assert.deepEqual(axes([{ a: true, b: null, c: " ", d: "Infinity", e: 1e20, f: [] }]), []);
  const long = "x".repeat(64);
  assert.deepEqual(axes([{ "": 1, [long]: 0, [long + "x"]: 2 }, { two: -2 }]), [long, "two"]);
});

test("late numeric-looking keys are distinct and inherited values are never plotted", () => {
  const result = [{ id: 1 }, { "2": "0", constructor: "-1" }, Object.assign(Object.create({ "2": 5 }), { constructor: 3 })];
  assert.deepEqual(axes(result), ["2", "constructor", "id"]);
  assert.deepEqual(chartPoints(result, "2", "constructor", false), [{ x: 0, y: -1, season: null }]);
});

test("each source row is assigned exactly once, including when both axes and season are missing", () => {
  const data = rows.concat([{ b: 3, c: Number.MAX_SAFE_INTEGER + 1 }, { b: "NaN", c: false }]);
  const one = inspectPairs(data, "b", "c", false);
  const split = inspectPairs(data, "b", "c", true);
  assert.deepEqual(one.sources, [2, 3, 4, 6]);
  assert.deepEqual(one.excluded.Season, []);
  assert.deepEqual(split.sources, [2, 3, 4]);
  assert.deepEqual(split.excluded, { "Both axes": [1, 8], "X only": [5], "Y only": [7], Season: [6] });
  for (const { points, sources, excluded } of [one, split]) {
    assert.equal(points.length, sources.length);
    assert.deepEqual(sources.concat(Object.values(excluded).flat()).sort(), data.map((_, i) => i + 1));
    for (const point of points) assert.deepEqual(Object.keys(point), ["x", "y", "season"]);
  }
});

test("season labels use the same integer bounds as chart exports", () => {
  const data = [1799, 1800, "2023", 2023.5, 2500, 2501, null].map(season => ({ season, x: 0, y: 2 }));
  const split = inspectPairs(data, "x", "y", true);
  assert.deepEqual(split.sources, [2, 3, 5]);
  assert.deepEqual(split.excluded.Season, [1, 4, 6, 7]);
});

test("trend conflicts identify all original source rows within each series", () => {
  const split = inspectPairs(rows, "b", "c", true);
  const one = inspectPairs(rows, "b", "c", false);
  assert.deepEqual(trendConflicts(split.points, split.sources), [{ x: 3, season: 2024, rows: [2, 3] }]);
  assert.deepEqual(trendConflicts(one.points, one.sources), [{ x: 3, season: null, rows: [2, 3, 4] }]);
  assert.equal(repeatedX(split.points), true);
  assert.equal(repeatedX(split.points.slice(1)), false);
  assert.equal(repeatedX(inspectPairs(rows, "c", "b", true).points), false);
});

const settings = {
  x: "b", y: "c", xUnit: "min", yUnit: "pts", mode: "scatter",
  query: { ...initialQuery("nba", "stats"), column: "team", value: "ABC", order: "c", descending: true },
};

test("copyable summary follows plotted points, labeled units, query and series counts", () => {
  const points = chartPoints(rows, "b", "c", true).reverse();
  const chart = chartSchema.parse({ ...settings, points });
  const text = chartSummary(chart, rows.length);
  assert.match(text, /Scatter · 3 of 6 returned rows/);
  assert.match(text, /X · b \(min\) · 3 to 3/);
  assert.match(text, /Y · c \(pts\) · 1 to 4/);
  assert.match(text, /Rows by season · 2024 \(2\), 2025 \(1\)/);
  assert.match(text, /SportsDataverse · nba.stats · Limit 25/);
  assert.match(text, /team eq ABC · Order c descending/);
  assert.match(chartSvg(chart), /2024 · 2 plotted/);
  assert.equal(chartSchema.safeParse({ ...chart, mode: "trend" }).success, false);
});

test("trend summary uses single-series counts and retains exact negative and fractional values", () => {
  const points = chartPoints([{ b: -0.123456789, c: 0 }, { b: 1, c: 7 }], "b", "c", false);
  const chart = chartSchema.parse({ ...settings, points, mode: "trend", xUnit: "" });
  const text = chartSummary(chart, 2);
  assert.match(text, /Trend · 2 of 2 returned rows/);
  assert.match(text, /X · b · -0.123456789 to 1/);
  assert.match(text, /Single series/);
  assert.doesNotMatch(text, /Rows by season/);
});

test("overlay eligibility follows paid access and actually usable seasons without dropping ungrouped points", () => {
  const free = chartCoverage(rows, "b", "c", false, true);
  assert.equal(free.canCompare, false);
  assert.equal(free.seasons, 0);
  assert.deepEqual(free.points, chartPoints(rows, "b", "c", false));
  const enabled = chartCoverage(rows, "b", "c", true, true);
  assert.equal(enabled.seasons, 2);
  assert.deepEqual(enabled.points, chartPoints(rows, "b", "c", true));
  assert.deepEqual(chartCoverage(rows, "b", "c", true, false).points, free.points);
  const wide = rows.concat([{ b: 1, c: 8, season: 2023 }, { b: 1, c: 2, season: 2022 }]);
  const capped = chartCoverage(wide, "b", "c", true, true);
  assert.equal(capped.seasons, 4);
  assert.equal(capped.canCompare, false);
  assert.deepEqual(capped.points, chartPoints(wide, "b", "c", false));
});

test("filtered dashboard summaries distinguish list rows from the full returned page", () => {
  const points = chartPoints(rows.slice(1, 3), "b", "c", false);
  const text = chartSummary(chartSchema.parse({ ...settings, points }), 2, true);
  assert.match(text, /2 of 2 matching list rows/);
  assert.doesNotMatch(text, /returned rows/);
});
