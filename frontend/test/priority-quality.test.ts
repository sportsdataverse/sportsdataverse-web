import assert from "node:assert/strict";
import test from "node:test";
import { releases } from "../lib/publicQuality.ts";
import { releaseAudit } from "../lib/releaseAudit.ts";

test("a baseline has no implied growth, gaps and reused files are explicit", () => {
  const base = { ...releases[0], year: 2022, rows: 100 };
  const [latest, first] = releaseAudit([{ ...base, year: 2024, rows: 95 }, base]);
  assert.equal(first.row_change, null);
  assert.equal(latest.percent_change, -5);
  assert.equal(latest.intervening_seasons, 1);
  assert.equal(latest.flags, "Repeated digest / Shared URL / Season gap / Row change at least 5%");
});
test("only the nearest earlier release in the same series is a baseline", () => {
  const rows = releaseAudit(releases);
  const target = rows.find(r => r.slug === "nba-schedule" && r.year === 2026)!;
  assert.equal(target.prior_year, 2025);
  assert.equal(target.prior_sha256, rows.find(r => r.slug === target.slug && r.year === 2025)?.sha256);
  assert.equal(rows.find(r => r.slug === "mbb-rosters")?.prior_year, null);
});
