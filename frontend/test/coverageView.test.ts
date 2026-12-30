import assert from "node:assert/strict";
import { test } from "node:test";
import counts from "../content/publicCoverage.json" with { type: "json" };
import { availability, coverageCell } from "../lib/availability.ts";
import { datasets } from "../lib/publicData.ts";
import {
  allCoverage, changePoints, coverageLink, coverageRecords, coverageSelection,
  chooseSeasons, coverageView, formatChange, previousPair, type Filters,
} from "../lib/coverageView.ts";
import { csv } from "../lib/workspaceQuery.ts";

const rows = availability(counts);
const view = (filters: Partial<Filters>) => coverageView(rows, { ...allCoverage, ...filters });

test("catalog links preserve each approved dataset and season", () => {
  for (const dataset of datasets) for (const release of dataset.releases) {
    const filters = coverageSelection(rows, { dataset: dataset.slug, season: String(release.year) });
    assert.ok(filters);
    const { visible, total } = view(filters);
    assert.equal(total, dataset.fields.length);
    assert.ok(visible.every(row => row.slug === dataset.slug && row.cells.length === 1 &&
      row.cells[0].year === release.year && row.cells[0].total === release.rowCount));
  }
});

test("share links round-trip approved filters and discard unrelated search input", () => {
  const filters = {
    league: "MBB", dataset: "mbb-rosters", field: "full_name", season: "2025", status: "Gaps",
    compare: "2026", order: "drop", minMissing: "2", change: "unknown",
  };
  const selection = coverageSelection(rows, { ...{ note: "unrelated" }, ...filters });
  assert.deepEqual(selection, filters);
  assert.ok(selection);
  const link = new URL(coverageLink(selection));
  assert.equal(link.origin + link.pathname, "https://www.sportsdataverse.org/data/availability");
  assert.deepEqual(coverageSelection(rows, Object.fromEntries(link.searchParams)), selection);
  assert.ok(!link.href.includes("unrelated"));
  assert.equal(coverageLink(allCoverage), link.origin + link.pathname);
});

test("stale and conflicting views fail closed, valid unmeasured seasons stay visible", () => {
  assert.deepEqual(coverageSelection(rows, {}), allCoverage);
  for (const params of [
    { dataset: "" }, { season: "02025" }, { season: ["2025", "2025"] }, { field: "restricted" },
    { dataset: ["nba-rosters"] }, { status: "Unsupported" }, { league: "NBA", dataset: "mbb-rosters" },
    { dataset: "nba-rosters", field: "away_score" }, { compare: "2025" }, { season: "2025", compare: "2025" },
    { season: "2025", compare: "1901" }, { order: "highest" }, { order: ["lowest", "lowest"] },
    { season: "2025", order: "drop" }, { change: "down" },
    { season: "2026", compare: "2025", change: ["up", "down"] },
    { season: "2026", compare: "2025", change: "toString" },
  ]) assert.equal(coverageSelection(rows, params), null);
  const absent = coverageSelection(rows, { dataset: "mbb-rosters", season: "2026", status: "Unknown" });
  assert.ok(absent);
  assert.equal(view(absent).shown, 4);
});

test("the shortcut chooses the latest pair measured for the same field and respects the selected season", () => {
  const latest = { season: "2026", compare: "2025" };
  assert.deepEqual(previousPair(rows, allCoverage), latest);
  assert.equal(previousPair(rows, { ...allCoverage, dataset: "mbb-rosters" }), null);
  assert.equal(previousPair(rows, { ...allCoverage, season: "2024" }), null);
  const [current, prior, older] = datasets[0].releases;
  const sparse = availability({
    [current.sha256]: { rows: current.rowCount, populated: { season: 0 } },
    [prior.sha256]: { rows: prior.rowCount, populated: { value: 1 } },
    [older.sha256]: { rows: older.rowCount, populated: { season: 1 } },
  });
  assert.deepEqual(previousPair(sparse, allCoverage), { season: "2026", compare: "2024" });
  assert.equal(previousPair(sparse, { ...allCoverage, season: "2025" }), null);
});

test("change filters preserve comparison counts, separate missing pairs and clear when leaving comparison", () => {
  const pair = { ...allCoverage, season: "2026", compare: "2025", order: "drop", change: "unknown" };
  const result = view(pair);
  assert.equal(result.total, 19);
  assert.equal(result.comparable, 15);
  assert.equal(result.shown, 4);
  assert.ok(coverageRecords(result.visible).every(r => r.change_percentage_points === null));
  assert.equal(view({ ...pair, change: "same" }).shown, 15);
  assert.equal(view({ ...pair, change: "down" }).shown, 0);
  assert.deepEqual(chooseSeasons(pair, "2025"), { ...allCoverage, season: "2025" });
  assert.equal(chooseSeasons({ ...pair, order: "missing" }, "").order, "missing");
});

test("largest drops sort by change in coverage, include verified zero and reverse consistently on swap", () => {
  const dataset = datasets[0];
  const [current, prior] = dataset.releases;
  const sample = availability({
    [current.sha256]: { rows: current.rowCount, populated: {
      season: 690, team_abbreviation: 0, stat_name: 1380, value: 0,
    } },
    [prior.sha256]: { rows: prior.rowCount, populated: {
      season: 1380, team_abbreviation: 1380, stat_name: 0, value: 0,
    } },
  });
  const pair = { ...allCoverage, dataset: dataset.slug, season: "2026", compare: "2025", order: "drop" };
  const ordered = (filters: Filters) => coverageRecords(coverageView(sample, filters).visible)
    .map(r => r.change_percentage_points);
  assert.deepEqual(ordered(pair), [-100, -50, 0, 100, null]);
  const declines = { ...pair, change: "down" };
  assert.deepEqual(ordered(declines), [-100, -50]);
  assert.deepEqual(ordered({ ...declines, status: "Partial" }), [-50]);
  assert.deepEqual(ordered({ ...declines, minMissing: "700" }), [-100]);
  assert.deepEqual(ordered(chooseSeasons(declines, pair.compare, pair.season)), [-100]);
  assert.deepEqual(ordered({ ...pair, change: "up" }), [100]);
});

test("a malformed minimum never broadens a view or makes an export", () => {
  for (const minMissing of ["-1", "01", "1.0", "1e2", "1 ", " 1", "9007199254740992", "foo"]) {
    assert.equal(coverageSelection(rows, { minMissing }), null);
    const result = view({ minMissing });
    assert.equal(result.invalid, true);
    assert.equal(result.shown, 0);
    assert.deepEqual(coverageRecords(result.visible), []);
  }
  assert.equal(coverageSelection(rows, { minMissing: ["1", "2"] }), null);
  assert.equal(coverageSelection(rows, { minMissing: "" }), null);
});

test("the minimum applies per measured cell, preserves the denominator and leaves baselines intact", () => {
  const zero = view({ minMissing: "0" });
  assert.equal(zero.shown, 45);
  assert.equal(zero.total, 57);
  assert.equal(zero.measured, 45);
  assert.equal(zero.counts.Unknown, 0);
  assert.equal(zero.missing, 16);
  assert.equal(view({ status: "Unknown" }).missing, null);
  assert.equal(view({ status: "Complete" }).missing, 0);
  const visible = view({ minMissing: "14", season: "2025", compare: "2026", status: "Gaps" });
  assert.equal(visible.shown, 1);
  assert.equal(visible.missing, 14);
  assert.equal(visible.counts.Partial, 1);
  const [record] = coverageRecords(visible.visible);
  assert.equal(record.field, "position_abbreviation");
  assert.equal(record.comparison_season, 2026);
  assert.equal(record.comparison_rows, null);
  assert.equal(view({ minMissing: "15" }).shown, 0);
});

test("most missing combines visible seasons and preserves ties, measured zeroes and export order", () => {
  const dataset = datasets[0];
  const [latest, prior] = dataset.releases;
  const sample = availability({
    [latest.sha256]: { rows: latest.rowCount, populated: {
      season: latest.rowCount - 4, value: latest.rowCount - 3, team_abbreviation: latest.rowCount,
    } },
    [prior.sha256]: { rows: prior.rowCount, populated: {
      season: prior.rowCount, value: prior.rowCount - 2,
    } },
  });
  const ranked = (filters: Partial<Filters>) => coverageView(sample, {
    ...allCoverage, dataset: dataset.slug, order: "missing", ...filters,
  });
  const result = ranked({});
  assert.deepEqual(result.visible.slice(0, 3).map(r => r.fieldMissing), [5, 4, 0]);
  assert.equal(result.visible.at(-1)?.fieldMissing, null);
  assert.equal(result.missing, 9);
  assert.equal(ranked({ season: String(latest.year) }).visible[0].field, "season");
  assert.equal(ranked({ minMissing: "3" }).missing, 7);
  const unmeasured = ranked({ status: "Unknown" });
  assert.deepEqual(unmeasured.visible.map(r => r.field), dataset.fields);
  const filtered = ranked({ status: "Gaps", minMissing: "2" });
  assert.deepEqual(coverageRecords(filtered.visible).map(r => [r.field, r.missing]),
    [["value", 3], ["value", 2], ["season", 4]]);
});

test("the status filter does not redefine the summary denominator", () => {
  const { counts, total, shown, visible } = view({ status: "Partial" });
  assert.deepEqual(counts, { Complete: 43, Partial: 2, Missing: 0, Unknown: 12 });
  assert.equal(total, 57);
  assert.equal(shown, 2);
  assert.ok(visible.every(row => row.cells.every(cell => cell.status === "Partial")));
  assert.deepEqual(view({ field: "full_name", season: "2025" }).counts,
    { Complete: 1, Partial: 1, Missing: 0, Unknown: 0 });
  assert.equal(view({ status: "Missing" }).shown, 0);
  assert.deepEqual(coverageRecords(view({ status: "Missing" }).visible), []);
});

test("gaps include verified zero and partial values, sorted by exact coverage in the CSV", () => {
  const dataset = datasets.find(d => d.slug === "mbb-rosters")!;
  const release = dataset.releases.find(r => r.year === 2025)!;
  const sample = availability({ [release.sha256]: {
    rows: release.rowCount, populated: { season: 15221, full_name: 15220, team_display_name: 0 },
  } });
  const filters = { ...allCoverage, dataset: dataset.slug, status: "Gaps", order: "lowest" };
  const result = coverageView(sample, filters);
  assert.deepEqual(result.counts, { Complete: 0, Partial: 2, Missing: 1, Unknown: 9 });
  assert.equal(result.total, 12);
  assert.equal(result.shown, 3);
  assert.equal(result.visible[1].cells[0].percent, result.visible[2].cells[0].percent);
  assert.deepEqual(coverageRecords(result.visible).map(r => r.populated), [0, 15220, 15221]);
  const all = coverageView(sample, { ...filters, status: "" });
  assert.deepEqual(all.visible.map(r => r.field), ["team_display_name", "full_name", "season", "position_abbreviation"]);
  // The comparison has verified values, but every displayed value is unknown. Preserve catalog order.
  const unknown = coverageView(sample, { ...filters, status: "", season: "2026", compare: "2025" });
  assert.deepEqual(unknown.visible.map(r => r.field), dataset.fields);
});

test("lowest first uses the weakest visible season and keeps the original field order on ties", () => {
  const dataset = datasets[0];
  const [latest, prior] = dataset.releases;
  const sample = availability({
    [latest.sha256]: { rows: latest.rowCount, populated: { season: latest.rowCount, value: latest.rowCount } },
    [prior.sha256]: { rows: prior.rowCount, populated: { season: prior.rowCount, value: 1 } },
  });
  const ranked = (season: string) => coverageView(sample, {
    ...allCoverage, dataset: dataset.slug, season, order: "lowest",
  }).visible.slice(0, 2).map(row => row.field);
  assert.deepEqual(ranked(""), ["value", "season"]);
  assert.deepEqual(ranked(String(latest.year)), ["season", "value"]);
});

test("missing release, unverifiable field and verified zero remain distinct", () => {
  const absent = coverageRecords(view({ dataset: "mbb-rosters", field: "full_name", season: "2026" }).visible)[0];
  assert.equal(absent.status, "Unknown");
  assert.equal(absent.rows, null);
  assert.equal(absent.missing, null);
  assert.match(absent.reason, /No public release/);

  const release = datasets[0].releases[0];
  const selection = { ...allCoverage, dataset: datasets[0].slug, field: "season", season: String(release.year) };
  const record = (total: number, count: number) => {
    const sample = availability({ [release.sha256]: { rows: total, populated: { season: count } } });
    return coverageRecords(coverageView(sample, selection).visible)[0];
  };
  for (const unknown of [record(1, 1), record(release.rowCount, -1), record(release.rowCount, Infinity)]) {
    assert.equal(unknown.rows, release.rowCount);
    assert.equal(unknown.status, "Unknown");
    assert.match(unknown.reason, /No verified measurement/);
    assert.equal(unknown.populated, null);
    assert.equal(unknown.missing, null);
  }
  const missing = record(release.rowCount, 0);
  assert.equal(missing.status, "Missing");
  assert.equal(missing.missing, release.rowCount);
  assert.equal(missing.populated, 0);
});

test("percentage points use unrounded populated fractions with the comparison as baseline", () => {
  const cell = (populated: number, total: number) => ({
    year: 2025, ...coverageCell(populated, total), populated, total, missing: total - populated,
  });
  assert.equal(changePoints(cell(3, 4), cell(1, 2)), 25);
  assert.equal(changePoints(cell(1, 2), cell(3, 4)), -25);
  assert.equal(formatChange(changePoints(cell(1, 2), cell(2, 4))), "No change");
  assert.equal(formatChange(changePoints(cell(9999, 10000), cell(1, 1))), "Down 0.01 percentage points");
  assert.equal(formatChange(changePoints(cell(1, 100), cell(0, 10))), "Up 1 percentage point");
  const high = cell(15221, 15223), low = cell(15220, 15223);
  assert.equal(high.percent, low.percent);
  assert.match(formatChange(changePoints(high, low)), /Up <0.01/);
  assert.match(formatChange(changePoints(low, high)), /Down <0.01/);
  assert.equal(formatChange(null), "Comparison unavailable");
});

test("comparison stays within the field and status filtering applies only to the selected season", () => {
  const release = datasets[0].releases[0];
  const measurements = { ...counts, [release.sha256]: { rows: release.rowCount, populated: { season: 690 } } };
  const { visible } = coverageView(availability(measurements), {
    ...allCoverage, dataset: datasets[0].slug, season: String(release.year), compare: "2025", status: "Partial",
  });
  assert.equal(visible.length, 1);
  assert.equal(visible[0].baseline?.status, "Complete");
  assert.equal(coverageRecords(visible)[0].change_percentage_points, -50);
});

test("the selected CSV includes exact counts, keeps unknown baselines blank and excludes other fields", () => {
  const records = coverageRecords(view({
    season: "2025", field: "full_name", status: "Partial", compare: "2026",
  }).visible);
  const lines = csv(records).split("\r\n");
  assert.equal(lines.length, 2);
  assert.equal(lines[1], '"MBB","mbb-rosters","full_name","2025","Partial","15223","15221","2","","2026","","",""');
  assert.equal(coverageRecords(view({}).visible).length, 57);
});
