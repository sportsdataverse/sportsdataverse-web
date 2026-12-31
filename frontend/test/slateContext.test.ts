import test from "node:test";
import assert from "node:assert/strict";
import { dailyScores, dailyCsv, slateContext } from "../lib/dailyScores.ts";

test("daily ranks and comparison mean use distinct denominators",()=>{
  const d = dailyScores({})!, context = slateContext(d)!;
  assert.equal(context.selected.points_per_game,234.8);
  assert.equal(context.selected.close_pct,10);
  assert.equal(context.selected.score_rank,1+context.days.filter(g=>g.points_per_game>234.8).length);
  assert.equal(context.selected.close_rank,1+context.days.filter(g=>g.margin_per_game<context.selected.margin_per_game).length);
  const records = d.slate.days.flatMap(date=>dailyScores({date})!.rows);
  assert.equal(context.average,records.reduce((s,g)=>s+g.host+g.road,0)/records.length);
  assert.notEqual(context.nearest.date,d.date);
  assert.equal(context.high.score_rank,1);
  assert.equal(context.tight.close_rank,1);
});
test("matching days by size respects the game filter and retained navigation",()=>{
  const d = dailyScores({peer:"size",sample:"Within 5",order:"Widest"})!;
  const context = slateContext(d)!;
  assert.ok(context.days.length>1);
  assert.ok(context.days.every(day=>day.games===1 && day.close_pct===100));
  const params = d.query();
  params.set("detail","context");
  const text = dailyCsv(params)!;
  assert.equal(text.trim().split(/\r?\n/).length,context.days.length+1);
  assert.ok(text.includes("peer=size") && text.includes(d.slate.source.sha256));
  assert.equal(dailyScores(d.query({date:context.nearest.date}))!.order,"Widest");
});
test("empty days and bad comparison parameters cannot export a daily comparison",()=>{
  for (const query of ["date=2026-02-15&sample=Club+games","peer=other","peer=size&peer=size"])
    assert.equal(dailyCsv(new URLSearchParams(query+"&detail=context")),null);
});
