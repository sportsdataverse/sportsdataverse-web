import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";

const script = fileURLToPath(new URL("../scripts/atlas-recovery.mjs", import.meta.url));
const time = (i: number) => new Date(Date.UTC(2020,0,1,12,i*5)).toISOString().replace(".000Z","Z");
const sample = {
  rollout: time(0), alerts: [time(-2), time(-1)], servers: 2, intervalSeconds: 300,
  threshold: { value: 100, unit: "connections" }, consumers: ["api","web"],
  buckets: Array.from({length: 12}, (_, i) => ({
    end: time(i-5), production: 100, preview: 1, maxima: [i<6?100:80, i<6?90:70],
  })),
};
function read(input: object) {
  const result = spawnSync(process.execPath,[script],{input:JSON.stringify(input), encoding:"utf8"});
  assert.equal(result.status,0,result.stderr);
  return JSON.parse(result.stdout);
}
test("reports comparable windows but never clears an expired sample", () => {
  const r = read({...sample, secret:"private"});
  assert.deepEqual(r.before.peakByServer,[100,90]);
  assert.equal(r.peakChange,-20);
  assert.equal(r.belowThresholdSeconds,1800);
  assert.equal(r.alerts[0].secondsFromRollout,-600);
  assert.equal(r.status,"open");
  assert.equal(JSON.stringify(r).includes("private"),false);
});
test("gaps, mixed traffic and an unknown threshold withhold evidence", () => {
  const buckets = sample.buckets.filter((_,i)=>i!==9);
  const r = read({...sample,buckets});
  assert.equal(r.missingBuckets,1);
  assert.equal(r.belowThresholdSeconds,600);
  assert.equal(r.peakChange,null);
  const low = read({...sample,threshold:null,buckets:sample.buckets.map((b,i)=>i>5?{...b,preview:0}:b)});
  assert.equal(low.peakChange,null);
  assert.equal(low.belowThresholdSeconds,0);
  assert.equal(read({...sample,buckets:[]}).lastSample,null);
});
test("checks threshold equality and peak decay during a quiet interval",()=>{
  const buckets = sample.buckets.map((b,i)=>i===10?{...b,maxima:[100,60]}:i===11?{...b,production:0,preview:0}:b);
  const r = read({...sample,buckets});
  assert.equal(r.quietSeconds,300);
  assert.equal(r.quietPeakChange,-20);
  assert.equal(r.belowThresholdSeconds,300);
  const bad = spawnSync(process.execPath,[script],{input:JSON.stringify({...sample,consumers:["private"]}),encoding:"utf8"});
  assert.equal(bad.status,1);
  assert.doesNotMatch(bad.stderr,/private/);
});
