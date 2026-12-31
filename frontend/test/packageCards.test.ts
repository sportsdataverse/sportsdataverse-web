import assert from "node:assert/strict";
import test from "node:test";
import sample from "./fixtures/ecosystem-summary.json" with { type: "json" };
import { normalizeSummary } from "../lib/ecosystemStatus.ts";
import { directorySections, directoryStatus } from "../lib/packageCards.ts";

test("the public guide is a fallback only on read failure, never a substitute for zero published records", () => {
  const fallback = directorySections(null);
  assert.deepEqual(fallback.map(s => s.items.length), [1,1,1]);
  assert.ok(fallback.every(s => s.items[0].releaseHref && !s.items[0].docsHref));
  assert.equal(directorySections([]).flatMap(s => s.items).length, 0);
});

test("card transport keeps safe resources and drops redundant search text, publication metadata and unsafe links", () => {
  const row = {
    _id: "x", repoType: "R" as const, title: "hoopR", sports: "Basketball", content: "Example",
    sourceHref: "https://github.com/sportsdataverse/hoopR", docsHref: "javascript:invalid",
    dataRepoHref: "https://user@example.org/", published: true, updatedAt: "omit",
  };
  const group = directorySections([row, { ...row, title: "sportsdataverse", _id: "y" }])[1];
  assert.deepEqual(group.items.map(p => p._id), ["y", "x"]);
  const pkg = group.items[1];
  assert.ok(pkg.sheet && pkg.cran && pkg.doi && pkg.sourceHref);
  assert.doesNotMatch(JSON.stringify(pkg), /javascript|user@|updatedAt|published|search/);
});

test("a package with its own sheet also links the combined one, and a package without one links it once", () => {
  const row = { _id: "x", repoType: "R" as const, sports: "Football", content: "", sourceHref: "https://github.com/sportsdataverse/sdvplotR" };
  const [cfb, plot] = ["cfb4th", "sdvplotR"].map(title => directorySections([{ ...row, title }])[1].items[0]);
  const combined = "/cheatsheets/sdvplotR-cfb4th-cfbseedR.pdf";
  assert.equal(plot.sheet, "/cheatsheets/sdvplotR.pdf");
  assert.deepEqual(plot.extraSheets, [{ href: combined, label: "College football cheat sheet" }]);
  assert.equal(cfb.sheet, combined);
  assert.deepEqual(cfb.extraSheets, []);
});

test("pending and unavailable status reads leave the static directory intact", async () => {
  const groups = directorySections(null);
  let resolve!: (s: ReturnType<typeof normalizeSummary>) => void;
  const result = directoryStatus(groups, new Promise(done => { resolve = done; }));
  assert.equal(groups[1].items[0].title, "hoopR");
  resolve(normalizeSummary(sample));
  assert.ok((await result)!["starter-R"].length > 0);
  assert.equal(await directoryStatus(groups, Promise.resolve(null)), null);
});
