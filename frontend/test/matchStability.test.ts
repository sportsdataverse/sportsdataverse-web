import assert from "node:assert/strict";
import test from "node:test";
import { similarTeams, matchStability, similarityDownload, similarityProfiles } from "../lib/teamSimilarity.ts";

test("leave-one-out distances use the same candidate pool and the remaining metrics", () => {
  for (const {id:profile} of similarityProfiles) for (const distance of ["rms","mean"]) {
    const report = similarTeams({ profile, distance, team: "MIA", compare:"2026", own: "include" })!;
    const checks = matchStability(report);
    assert.equal(checks.length, report.detail!.parts.length);
    for (const s of checks) {
      const scores = report.rows.map(r => {
        const gaps = r.parts.filter(p => p.metric !== s.metric).map(p => Math.abs(p.gap));
        return distance === "rms" ? Math.sqrt(gaps.reduce((a,b) => a + b*b,0) / gaps.length) :
          gaps.reduce((a,b) => a+b,0) / gaps.length;
      });
      const sorted = scores.slice().sort((a,b) => a-b);
      assert.equal(s.rank, sorted.indexOf(scores[0]) + 1);
      assert.equal(s.score, scores[0]);
      assert.equal(s.lowest, sorted[0]);
      assert.equal(s.stayed, scores.filter((v,i) => report.rows[i].rank <= 5 && v <= sorted[4]).length);
    }
  }
});

test("stability CSV retains the chosen match and rejects repeated or unknown detail", () => {
  const data = similarityDownload(new URLSearchParams("detail=stability&team=MIA&match=BOS&profile=passing"))!.data;
  assert.equal(data.split("\r\n").length, 4);
  assert.match(data, /"BOS","passing"/);
  for (const query of ["detail=bad", "detail=stability&detail=stability"])
    assert.equal(similarityDownload(new URLSearchParams(query)), null);
});
