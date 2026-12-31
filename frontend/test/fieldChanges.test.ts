import test from "node:test";
import assert from "node:assert/strict";
import { parseCsv } from "../lib/csvProfile.ts";
import { reconcile, fieldChanges, fieldChangesCsv } from "../lib/reconcile.ts";

const a = parseCsv("id,team,score\na,A,\nb,B,12\nc,C, 4\nd,D,na\ne,E,test\nf,F,8\ng,G,4\ng,G,5");
const b = parseCsv("key,score,team\nb, ,B\na,22,New\nd,NA,D\nc,4,C\ne,=bad,E\nf,8,H\ng,44,G");
const result = reconcile(a,b,0,0);
test("field edits include later changes across reordered columns and exclude ambiguous records",()=>{
  const {edits,pairs,counts,rate} = fieldChanges(result,1,a,b);
  assert.equal(pairs,6);
  assert.equal(rate,100*5/6);
  assert.equal(edits.length,result.shared[1].changes);
  assert.deepEqual(edits.map(e=>e.after_row),[2,1,4,3,5]);
  assert.deepEqual(edits.map(e=>e.category),["Filled","Cleared","Spacing only","Case only","Replaced"]);
  assert.deepEqual(Object.values(counts),[1,1,1,1,1]);
});
test("field export masks cell content by default and protects spreadsheet formulas on reveal",()=>{
  const {edits} = fieldChanges(result,1,a,b);
  assert.doesNotMatch(fieldChangesCsv(edits,"score",false),/=bad|test|"from"/);
  assert.match(fieldChangesCsv(edits,"score",true),/'=bad/);
});
test("zero pairs does not imply zero change rate",()=>{
  const c = parseCsv("id,score\nx,7");
  const audit = fieldChanges(reconcile(a,c,0,0),0,a,c);
  assert.equal(audit.rate,null);
  assert.deepEqual(audit.edits,[]);
});
