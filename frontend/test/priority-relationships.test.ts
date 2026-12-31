import assert from "node:assert/strict";
import test from "node:test";
import { relationshipSensitivity, relationships, relationshipsDownload, correlation, rankCorrelation } from "../lib/teamRelationships.ts";

test("every unordered pair is tested once and the surviving sample gets new ranks", () => {
  const report = relationships({ season: "2026", team: "MIA" })!;
  const { singles, pairs, groups } = relationshipSensitivity(report);
  assert.equal(singles.length, 14);
  assert.equal(pairs.length, 91);
  assert.equal(new Set(pairs.map(p => [p.first, p.second].sort().join("/"))).size, 91);
  assert.equal(singles.find(s => s.first === "MIA")?.pearson_after, report.selected!.without);
  for (const p of pairs) {
    const sample = report.rows.filter(r => r.code !== p.first && r.code !== p.second);
    const x = sample.map(s => s.x), y = sample.map(s => s.y);
    assert.equal(sample.length, 12);
    assert.equal(p.pearson_after, correlation(x, y));
    assert.equal(p.spearman_after, rankCorrelation(x, y));
  }
  assert.equal(groups[1][0].high, Math.max(...pairs.map(p => p.pearson_after!)));
});

test("degenerate omissions stay undefined and duplicate selectors are rejected", () => {
  const report = relationships({})!;
  const { pairs, groups } = relationshipSensitivity({ ...report, rows: report.rows.slice(0, 3) });
  assert.ok(pairs.every(p => p.pearson_after === null && p.spearman_reversed === null));
  assert.equal(groups[1][1].low, null);
  assert.equal(relationshipsDownload(new URLSearchParams("detail=sensitivity&detail=bad")), null);
});
