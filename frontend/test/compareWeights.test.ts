import assert from "node:assert/strict";
import test from "node:test";
import { compareWeights, scheduleDifficulty, difficultyCsv } from "../lib/scheduleDifficulty.ts";
test("weight comparisons agree with independently reranking both samples and explain the difference",()=>{
  for (const options of [{},{team:"MIA",recent:"20",sample:"Away"},{min:"10",through:"2024-10-30"}]) {
    const a=scheduleDifficulty(options)!, b=scheduleDifficulty({...options,weight:"Per opponent"})!;
    const {ranks,details}=compareWeights(a);
    for (const t of ranks) {
      const first=a.rows.find(v=>v.code===t.team)!, second=b.rows.find(v=>v.code===t.team)!;
      assert.deepEqual([t.game_rank,t.opponent_rank,t.game_score,t.opponent_score],[first.rank,second.rank,first.score,second.score]);
    }
    if (details.length) assert.ok(Math.abs(details.reduce((s,d)=>s+d.effect_pp,0)-100*(a.focus.average!-b.focus.average!))<1e-9);
  }
});
test("exports keep ineligible teams without fabricating opponent effects",()=>{
  const h=scheduleDifficulty({through:"2024-10-22"})!;
  assert.equal(difficultyCsv(h.query({detail:"effects"})),null);
  assert.equal(difficultyCsv(h.query({detail:"weights"}))!.split("\r\n").length,31);
  const r=scheduleDifficulty({})!;
  const data=difficultyCsv(r.query({detail:"effects"}))!;
  assert.ok(data.includes(r.source.sha256));
  assert.equal(data.split("\r\n").length,r.focus.rated.length+1);
});
