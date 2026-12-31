import assert from "node:assert/strict";
import test from "node:test";
import { scheduleWeights, weightReceipt } from "../lib/scheduleWeights.ts";

const games = (code: string, opponent: string, rest: string, margins: number[], side = "Away") =>
  margins.map((scored,i) => ({ code, opponent, rest, side, scored, allowed: 0, season: 2025,
    date: "2025-01-01", ref: [code,opponent,rest,i].join("-") }));
const sample = [
  ...games("A","C","Rested",[10,10,10,10,10]), ...games("B","C","Rested",[2]),
  ...games("A","C","Consecutive",[0]), ...games("B","C","Consecutive",[4]),
  ...games("A","D","Rested",[4]), ...games("B","D","Rested",[4]),
  ...games("B","E","Rested",[99],"Home"),
];
test("pooled target, capped mass, effective size, omission and receipt reconcile", () => {
  const d = scheduleWeights(sample,"A");
  const [,,full,capped] = d.models;
  assert.equal(full.gap,4);
  assert.equal(full.secondEffective!.toFixed(4), (25/11).toFixed(4));
  assert.equal(capped.gap!.toFixed(4), (8/3.5).toFixed(4));
  assert.deepEqual(d.omissions[0],{code:"C",gap:0,change:-4});
  assert.equal(d.baseline!.toFixed(6), (d.restMix! + full.gap!).toFixed(6));
  const rows = weightReceipt(d).filter(r => r.dimension === full.dimension && !r.cap_before_rescaling);
  assert.equal(rows.find(r=>r.group.startsWith("E"))!.weight,0);
  assert.equal(rows[0].first_raw,54/7);
  assert.equal(rows[0].second_raw,109/4);
  assert.equal(rows.reduce((sum,r)=>sum+r.first_contribution,0),6.8);
});
test("swapping teams reverses gaps and preserves weights, no support means no estimate", () => {
  const a = scheduleWeights(sample,"A"), b = scheduleWeights(sample,"B");
  a.models.forEach((m,i) => {
    assert.equal(m.gap,-b.models[i].gap!);
    assert.deepEqual(m.rows.map(r=>r.weight),b.models[i].rows.map(r=>r.weight));
  });
  assert.ok(scheduleWeights(sample.slice(0,3),"A").models.every(m=>m.gap===null));
});
