import { test } from "node:test";
import assert from "node:assert/strict";
import { unlocked } from "../lib/studies/shared.ts";
import { reconcile, leakage, baseline } from "../lib/studies/verification.ts";
import {
  sensitivity,
  gaps,
  cohorts,
  improvement,
} from "../lib/studies/comparison.ts";
import { citation, releases } from "../lib/studies/citations.ts";

test("known plans only, Scale has historical access", () => {
  for (const tier of ["free", "academic", "other"])
    assert.equal(unlocked(tier, "Hobby"), false);
  assert.equal(unlocked("plus", "Hobby"), true);
  assert.equal(unlocked("plus", "Developer"), false);
  assert.equal(unlocked("pro", "Scale"), false);
  assert.equal(unlocked("scale", "Developer"), true);
  assert.equal(unlocked("scale", "Scale"), true);
});
test("definitions, timing, missing evidence, unresolved values and duplicates", () => {
  const { left, right } = reconcile.example;
  const extra = { ...left[0], event: "other" };
  const { tables } = reconcile.run({
    left: [...left, extra],
    right: [...right, { ...extra, value: 5 }, { ...extra, event: "missing" }],
  });
  assert.deepEqual(
    tables[0].rows.map((r) => r.Reason),
    ["Timing differs", "Definition", "Unresolved", "Unmatched"],
  );
  assert.deepEqual(tables[1].rows, [...left, extra]);
  assert.throws(() => reconcile.run({ left: [...left, left[0]], right }));
});
test("late corrections and unknown timestamps quarantine the entire row", () => {
  const [clean, bad] = leakage.example;
  const correction = {
    ...bad,
    row: "three",
    features: [{ ...bad.features[0], name: "corrected" }],
  };
  const report = leakage.run([clean, bad, correction]);
  assert.deepEqual(report.download, [clean]);
  assert.deepEqual(
    report.tables[0].rows.map((r) => r.Issue),
    ["Late", "Unknown", "Late"],
  );
});
test("paired mean absolute errors use only eligible games", () => {
  const a = baseline.example[0];
  const late = {
    ...a,
    game: "third",
    baseline: { value: 20, published: "2025-01-02T00:00:00Z" },
  };
  assert.deepEqual(baseline.run([...baseline.example, late]).tables[0].rows, [
    { Month: "2025-01", Games: 1, Model: 2, Baseline: 5, Gain: 3 },
  ]);
});
test("50 point outlier drives change and empty rankings stay hidden", () => {
  const [lee] = sensitivity.run(sensitivity.example).tables[0].rows;
  assert.deepEqual(lee, {
    Player: "Lee",
    Rank: 1,
    Without: 2,
    Game: "a",
    Movement: 1,
  });
  assert.deepEqual(
    sensitivity.run({ metric: "pts", rows: [sensitivity.example.rows[0]] })
      .tables,
    [],
  );
});
test("opponent mix accounts for the raw change and insufficient overlap is explicit", () => {
  const { before, after } = improvement.example;
  assert.match(
    improvement.run({ before, after }).note,
    /Raw change 5. Matched change 0. 1 unmatched/,
  );
  assert.match(
    improvement.run({ before: before.slice(0, 1), after }).note,
    /Insufficient/,
  );
  assert.throws(() => improvement.run({ before: after, after: before }));
});
test("missing road trip bounds include the actual mean of 100", () => {
  const r = gaps.run(gaps.example);
  assert.match(r.note, /95 to 115/);
  assert.equal(r.tables[0].rows[1].Missing, "two");
  assert.throws(() => gaps.run({ ...gaps.example, low: 150 }));
});
test("cohort remains fixed across transfers, missing data, exits and new players", () => {
  const { cohort, seasons } = cohorts.example;
  const [a, b] = cohorts.run({
    cohort,
    seasons: [...seasons, { year: 2027, players: cohort, exits: [] }],
  }).tables[0].rows;
  assert.deepEqual(a, {
    Year: 2026,
    Original: 3,
    Retained: "0 · None",
    Transfers: "1 · A",
    Missing: "1 · B",
    Exits: "1 · C",
    Newcomers: "1 · D",
  });
  assert.equal(b.Original, a.Original);
  assert.equal(b.Retained, "3 · A, B, C");
});
test("citation choices can only contain approved recipes and original hashes", () => {
  for (const { digest } of releases) {
    const r = citation(digest)!;
    assert.ok(r.bib.includes(digest));
    assert.ok(r.text.includes("totalRebounds"));
    assert.equal(r.path, "/workspace/studies?revision=" + digest);
    assert.equal(citation(digest + "&secret=A"), null);
  }
});
