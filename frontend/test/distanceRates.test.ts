import test from "node:test";
import assert from "node:assert/strict";
import { distanceRates, rateLabel } from "../lib/platform/viz/distanceRates.ts";

const rows = Array.from({length:7}, (_,lo)=>({
  lo, n:lo===0 ? 4 : 0, made:lo===0 ? 1 : 0, sumXg:lo===0 ? 0.5 : 0, sumDist:0,
}));

test("a player curve ends with its kernel support, a league square can stand alone", () => {
  const rates = distanceRates(rows,1,"FG",[{x_lo:0,x_hi:5,rate:0.25}]);
  assert.deepEqual(rates[0],{rate:0.25,baseline:0.25,gap:0,n:4});
  assert.equal(rates[3].rate,0.25);
  assert.deepEqual(rates[4],{rate:null,baseline:0.25,gap:null,n:0});
  assert.match(rateLabel(rates[4],"FG"),/player unavailable · 0 nearby attempts · League 25% · Gap unavailable/);
  assert.equal(rates[5].baseline,null);
});
test("a zero reference is measured and impossible rates are excluded", () => {
  const rates = distanceRates(rows,1,"FG",[{x_lo:0,x_hi:1,rate:0},{x_lo:1,x_hi:2,rate:2}]);
  assert.equal(rates[0].gap,25);
  assert.equal(rates[1].baseline,null);
  assert.equal(rates[1].gap,null);
});
test("hockey uses the same attempted-shot support for both rates and gaps", () => {
  const rates = distanceRates(rows,2,"goals",null);
  assert.ok(rates.slice(0,4).every(d=>d.gap===12.5));
  assert.deepEqual(rates[4],{rate:null,baseline:null,gap:null,n:0});
  assert.deepEqual(distanceRates([],2,"goals",null),[]);
});
