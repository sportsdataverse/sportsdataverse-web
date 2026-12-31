import assert from "node:assert/strict";
import test from "node:test";
import { rankRuns, rankHistory, historyCsv } from "../lib/rankHistory.ts";

test("dated rank runs ignore unranked dates, respect ties and break at missing ranks",()=>{
  const rows=[null,2,1,null,2,3,4].map((rank,i)=>({date:String(i),rank,played:i!==2,tied:i===1?["ABC"]:[]}));
  const p=rankRuns(rows,2);
  assert.deepEqual([p.met,p.qualified,p.runs.length],[3,5,3]);
  assert.deepEqual(p.longestInside,{start:"1",finish:"2",inside:true,count:2,idle:1,shared:1,best:1,worst:2});
  assert.equal(p.current,p.longestOutside);
});
test("history targets do not change or bypass shared standings filters", () => {
  const params = new URLSearchParams("goal=20&cadence=Month+ends");
  assert.equal(rankHistory(params)?.goal, "20");
  assert.equal(params.get("goal"), "20");
  params.append("team", "BOS");
  params.append("team", "NY");
  assert.equal(rankHistory(params), null);
});
test("rank targets are cut off at the selected checkpoint and link back to each date",()=>{
  const h=rankHistory({goal:"2",cadence:"Month ends",at:"2024-12-31"})!;
  assert.deepEqual([h.progress.met,h.progress.qualified,h.progress.runs.length],[1,3,3]);
  const p=h.query(h.current.date);
  p.set("detail","runs");
  const csv=historyCsv(p)!;
  assert.equal(csv.split("\r\n").length,4);
  assert.ok(csv.includes("goal=2&at=2024-11-30") && csv.includes(h.report.source.sha256));
  for(const q of ["goal=0","goal=5&goal=3","detail=runs&detail=runs","team=MIA&through=2024-10-22&min=82&detail=runs"]) {
    assert.equal(historyCsv(new URLSearchParams(q)),null);
  }
});
