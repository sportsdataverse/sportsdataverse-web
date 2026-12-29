import { test } from "node:test";
import assert from "node:assert/strict";
import { datasets, license } from "../lib/publicData.ts";
import { catalogSelection, catalogView, changeSeason, emptyFilters, matchingFields, releaseText, rowChange } from "../lib/catalogView.ts";

test("every release link reopens its exact public sample, CSV and checksum", () => {
  for (const dataset of datasets) for (const release of dataset.releases) {
    const url = new URL(releaseText(dataset, release).link);
    assert.equal(url.origin + url.pathname, "https://www.sportsdataverse.org/data/catalog");
    assert.deepEqual([...url.searchParams], [["dataset", dataset.slug], ["season", String(release.year)]]);
    const selection = catalogSelection(Object.fromEntries(url.searchParams));
    assert.ok(selection);
    const view = catalogView(emptyFilters, selection);
    assert.equal(view.dataset, dataset);
    assert.equal(view.release, release);
    assert.equal(view.release.sha256.length, 64);
    assert.ok(view.release.sample.every(row => row.season === release.year));
  }
});

test("coverage links carry only the approved release identity for every sample", () => {
  for (const dataset of datasets) for (const release of dataset.releases) {
    const { coveragePath } = releaseText(dataset, release);
    assert.equal(coveragePath, "/data/availability?dataset=" + dataset.slug + "&season=" + release.year);
  }
});

test("missing, duplicate, unknown and stale identifiers cannot select another download", () => {
  assert.deepEqual(catalogSelection({}), { slug: "", year: "" });
  const dataset = "mbb-rosters", season = "2025";
  for (const query of [
    { season }, { dataset }, { dataset, season: "" }, { dataset: "private", season },
    { dataset, season: "2026" }, { dataset, season: "02025" },
    { dataset: [dataset, dataset], season }, { dataset, season: [season, season] },
  ]) assert.equal(catalogSelection(query), null);
});

test("link and citation omit unrelated URL or search input and identify the same source", () => {
  const selection = catalogSelection({ ...{ note: "private note" }, dataset: "nba-rosters", season: "2025" });
  assert.ok(selection);
  const { dataset, release } = catalogView({ ...emptyFilters, field: "full_name", term: "player" }, selection);
  assert.ok(dataset && release);
  assert.equal(release.year, 2025);
  const { link, citation } = releaseText(dataset, release);
  assert.equal(link, "https://www.sportsdataverse.org/data/catalog?dataset=nba-rosters&season=2025");
  for (const detail of ["ESPN via SportsDataverse", "NBA Player rosters", "2025 season",
    release.updated, release.url, "CC BY 4.0", license]) assert.ok(citation.includes(detail));
  assert.ok(!citation.includes("private note"));
});

const browse = (filters: Partial<typeof emptyFilters>) =>
  catalogView({ ...emptyFilters, ...filters }, { slug: "", year: "" });

test("combine exact season, exact sample field and league with token search", () => {
  const result = browse({ league: "NBA", season: "2024", field: "home_score", term: "game" });
  assert.deepEqual(result.results.map(d => d.slug), ["nba-schedule"]);
  assert.equal(result.release?.year, 2024);
  assert.equal(browse({ field: "full" }).results.length, 0);
  assert.equal(browse({ field: "full_name", season: "2024" }).release, undefined);
  assert.equal(browse({ league: "MBB", season: "2026" }).dataset, undefined);
  assert.equal(browse({ term: "2024", season: "2025" }).results.length, 0);
  assert.equal(browse(emptyFilters).results.length, datasets.length);
});

test("switching releases keeps the exact filter and search year in sync", () => {
  const filters = { ...emptyFilters, term: "NBA  2025 full_name", season: "2025", field: "full_name" };
  const next = changeSeason(filters, "2026", "panel");
  assert.equal(next.term, "NBA  2026 full_name");
  assert.equal(next.season, "2026");
  const { dataset, release } = catalogView(next, { slug: "nba-rosters", year: "2026" });
  assert.equal(dataset?.slug, "nba-rosters");
  assert.equal(release?.year, 2026);
  assert.equal(changeSeason(filters, "", "filter").term, filters.term);
  assert.equal(changeSeason({ ...filters, season: "" }, "2026", "panel").season, "");
  assert.equal(changeSeason({ ...filters, term: "team2025 2025\t2025" }, "2026", "filter").term, "team2025 2026\t2026");
});

test("name and definition matches explain the search without treating a year as a field", () => {
  const { dataset, release } = browse({ term: "2024 REBOUNDS" });
  assert.ok(dataset);
  assert.equal(release?.year, 2024);
  assert.deepEqual(matchingFields(dataset, "2024 REBOUNDS"), ["stat_name"]);
  assert.deepEqual(matchingFields(dataset, "team_abbreviation"), ["team_abbreviation"]);
  assert.deepEqual(matchingFields(dataset, "  "), []);
  assert.deepEqual(matchingFields(dataset, "2024"), []);
});

test("comparison uses the selected full CSV against the comparison year, never sample sizes", () => {
  const selected = browse({ field: "full_name", league: "NBA", season: "2026" }).release!;
  const baseline = browse({ field: "full_name", league: "NBA", season: "2025" }).release!;
  assert.equal(selected.sample.length, baseline.sample.length);
  assert.deepEqual(rowChange(selected.rowCount, baseline.rowCount), { difference: -135, percent: -135 / 672 * 100 });
  assert.deepEqual(rowChange(25, 20), { difference: 5, percent: 25 });
  assert.deepEqual(rowChange(20, 20), { difference: 0, percent: 0 });
  assert.deepEqual(rowChange(20, 0), { difference: 20, percent: null });
});
