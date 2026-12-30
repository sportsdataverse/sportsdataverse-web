import assert from "node:assert/strict";
import test from "node:test";
import { SITE } from "../lib/metadata.ts";
import { datasets, license } from "../lib/publicData.ts";
import { releases } from "../lib/publicQuality.ts";
import { parsePlan, planFile, releaseId, releaseManifest, releasePlan, toggleFiles } from "../lib/releasePlan.ts";
import { csv } from "../lib/workspaceQuery.ts";

test("only exact archive entries can be shared, with no partial selection on invalid input", () => {
  const id = releaseId(releases[0]);
  assert.deepEqual(parsePlan(undefined, releases), []);
  assert.deepEqual(parsePlan(id, releases), [id]);
  for (const bad of ["", id + ",", [id, id], id + "," + id, id + ",unknown",
    "mbb-rosters.2026", "nba-rosters.02025", "https://example.com/file.csv", "__proto__"]) {
    assert.equal(parsePlan(bad, releases), null);
  }
});

test("selecting a partially selected dataset completes it and clearing preserves other seasons", () => {
  const other = "mbb-rosters.2025";
  const nba = ["nba-rosters.2026", "nba-rosters.2025"];
  const partial = toggleFiles([other], [nba[1]]);
  const all = toggleFiles(partial, nba);
  assert.deepEqual(all, [other, ...nba]);
  assert.deepEqual(toggleFiles(all, nba), [other]);
  assert.deepEqual(toggleFiles(all, [other]), nba);
});

test("plan links, totals and URLs are deterministic across click order and repeated filenames", () => {
  const ids = ["nba-rosters.2025", "mbb-rosters.2025"];
  const plan = releasePlan(releases, [...ids].reverse());
  const { searchParams, origin, pathname } = new URL(plan.link);
  assert.equal(origin, SITE);
  assert.equal(pathname, "/data/releases");
  assert.deepEqual([...searchParams.keys()], ["files"]);
  assert.deepEqual(parsePlan(searchParams.get("files")!, releases), ids);
  assert.deepEqual(plan, releasePlan(releases, [...ids, ids[0], "unapproved"]));
  assert.equal(plan.rows, 15895);
  assert.equal(plan.datasets, 2);
  assert.equal(plan.seasons, 1);
  assert.equal(new Set(plan.urls.split("\n")).size, 2);
  assert.deepEqual(plan.urls.split("\n"), plan.selected.map(r => r.url));
  assert.equal(releasePlan(releases, []).path, "/data/releases");
});

test("selecting the archive counts distinct datasets and years, including shared seasons", () => {
  const files = releases.map(planFile);
  assert.ok(files.every(file => !("checked" in file) && !("status" in file)));
  const all = releasePlan(files, files.map(releaseId));
  assert.equal(all.datasets, datasets.length);
  assert.equal(all.seasons, 3);
  assert.equal(all.rows, 24553);
  assert.deepEqual(parsePlan(new URL(all.link).searchParams.get("files")!, files), files.map(releaseId));
  const empty = releasePlan(files, []);
  assert.deepEqual([empty.seasons, empty.datasets, empty.rows], [0, 0, 0]);
});

test("manifest includes the exact published digests, attribution and release-specific destinations", () => {
  const ids = releases.map(releaseId);
  const plan = releasePlan(releases.map(planFile), ids);
  const manifest = releaseManifest(plan, license);
  assert.deepEqual(releaseManifest(releasePlan(releases, ids.reverse()), license), manifest);
  assert.equal(manifest.files.length, datasets.flatMap(d => d.releases).length);
  assert.equal(manifest.totalRows, manifest.files.reduce((sum, r) => sum + r.rows, 0));
  for (const entry of manifest.files) {
    const dataset = datasets.find(d => d.slug === entry.dataset)!;
    const file = dataset.releases.find(r => r.year === entry.season)!;
    const params = "?dataset=" + dataset.slug + "&season=" + file.year;
    assert.deepEqual(entry, {
      dataset: dataset.slug, name: dataset.league + " · " + dataset.title, season: file.year,
      file: file.file, rows: file.rowCount, published: file.updated,
      sha256: file.sha256, url: file.url, catalog: SITE + "/data/catalog" + params,
      quality: SITE + "/data/quality" + params, attribution: "ESPN via SportsDataverse", license,
    });
  }
});

test("CSV inventory guards spreadsheet formulas and quotes labels", () => {
  const release = { ...releases[0], name: ' =1,"test"' };
  const plan = releasePlan([release], [releaseId(release)]);
  const rows = csv(releaseManifest(plan, license).files).split("\r\n");
  assert.equal(rows.length, 2);
  assert.match(rows[1], /"' =1,""test"""/);
  assert.ok(rows[1].includes(release.sha256));
});
