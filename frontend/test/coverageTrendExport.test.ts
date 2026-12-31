import assert from "node:assert/strict";
import { test } from "node:test";
import { auditSelection, trendCsv } from "../lib/coverageTrendExport.ts";

test("categories partition direction changes and page links retain matrix choices", () => {
  const all = auditSelection({})!;
  assert.equal(all.rows.length, 57);
  assert.equal(all.shown.length, 10);
  assert.equal(all.options.find(o => o.key === "shifted")?.count, 4);
  const filtered = auditSelection({ mode: "volume", dataset: "nba-schedule", compare: "2024", season: "2026" })!;
  assert.equal(filtered.rows.length, 4);
  assert.equal(filtered.back, "/data/availability?dataset=nba-schedule&season=2026&compare=2024");
  assert.ok(filtered.rows.every(r => r.prior?.year === 2024));
  assert.equal(auditSelection({ mode: "decline" })!.rows.length, 2);
});

test("CSV includes all pages, both source checks and no unrelated query text", () => {
  const page = auditSelection({ mode: "volume", page: "2" })!;
  const raw = trendCsv(new URL(page.download, "https://example.org").searchParams)!;
  assert.equal(page.shown.length, 2);
  assert.equal(raw.split("\r\n").length, page.rows.length + 1);
  const scores = trendCsv(new URLSearchParams("dataset=nba-schedule&field=home_score&season=2025&q=hidden"))!;
  assert.match(scores, /"1329","1329","0","5","5","0","5","1324"/);
  assert.match(scores, /nba_schedule_2024.csv/);
  assert.match(scores, /nba_schedule_2025.csv/);
  assert.doesNotMatch(scores, /hidden/);
});

test("no partial downloads for ambiguous, empty or out-of-range trend selections", () => {
  for (const invalid of ["mode=volume&mode=all", "mode=constructor", "field=fake", "season=2024&compare=2024",
    "mode=decline&dataset=mbb-rosters", "page=7", "season=2026&season=2025"]) {
    assert.equal(trendCsv(new URLSearchParams(invalid)), null);
  }
});
