import test from "node:test";
import assert from "node:assert/strict";
import { seasons, samples } from "../lib/teamBenchmarks.ts";
import { similarTeams, similarityProfiles, similarityDownload } from "../lib/teamSimilarity.ts";

test("archive profiles normalize each eligible population before exclusions", () => {
  for (const season of seasons) for (const compare of seasons) for (const min of samples) {
    for (const {id:profile} of similarityProfiles) for (const distance of ["rms","mean"]) {
      const result = similarTeams({season,compare,min,profile,distance,team:"MIA"})!;
      const { anchor, candidates, rows, link } = result;
      assert.equal(rows.length, compare === "2026" && min !== "1" ? 13 : 29);
      assert.ok(!rows.some(r => r.code === "MIA"));
      assert.ok(rows.every((r,i) => r.games >= Number(min) && (!i || rows[i - 1].score <= r.score)));
      for (const row of rows) {
        const gaps = row.parts.map(p => Math.abs(p.start.z - p.end.z));
        const sum = gaps.reduce((total,g) => total + (distance === "mean" ? g : g*g),0);
        assert.equal(row.score, distance === "mean" ? sum / gaps.length : Math.sqrt(sum / gaps.length));
      }
      const exported = similarityDownload(new URL(link(), "https://example.org").searchParams)!;
      assert.equal(exported.data.split("\r\n").length, rows.length + 1);
      assert.ok(exported.data.includes(anchor.source.digest) && exported.data.includes(candidates.source.digest));
    }
  }
});

test("a pair has the same standardized distance in either direction", () => {
  const result = similarTeams({season:"2026",compare:"2025",team:"MIA",profile:"scoring"})!;
  assert.equal(result.detail!.code,"MEM");
  assert.equal(result.detail!.score.toFixed(6),"0.235820");
  const reverse = similarTeams({season:"2025",compare:"2026",team:"MEM",match:"MIA",profile:"scoring"})!;
  assert.equal(result.detail!.score,reverse.detail!.score);
  assert.deepEqual(result.detail!.parts.map(p => p.gap),reverse.detail!.parts.map(p => -p.gap));
});

test("same team can enter across seasons, never against itself in one year", () => {
  assert.equal(similarTeams({own:"include"})!.rows.length,29);
  const cross = similarTeams({own:"include",compare:"2024",match:"BOS"})!;
  assert.equal(cross.rows.length,30);
  assert.equal(cross.detail!.code,"BOS");
  assert.equal(similarTeams({season:"2026"})!.rows.length,0);
  assert.equal(similarTeams({season:"2026",min:"1"})!.rows.length,29);
});

test("malformed, excluded and repeated settings cannot create a download", () => {
  for (const q of ["own=1","compare=2023","season=2026","profile=__proto__","distance=bad","team=bad",
    "match=BOS","match=MIA&match=GS","min=1&min=82","match=bad","compare=2026&match=LAL"]) {
    assert.equal(similarityDownload(new URLSearchParams(q)),null);
  }
});
