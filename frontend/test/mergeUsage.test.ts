import test from "node:test";
import assert from "node:assert/strict";
import { mergeUsage } from "../lib/csvMerge.ts";

const sources = [{ left: 1, right: 2 }, { left: 2, right: null }, { left: 3, right: 2 }, { left: null, right: 3 }];
test("source audit differentiates unmatched, excluded and reused even across nonadjacent outputs", () => {
  const audit = mergeUsage(sources,"right",3);
  assert.deepEqual(audit.rows.map(r=>r.kind), ["Excluded","Repeated","Unmatched"]);
  assert.equal(audit.rows[0].first_output,null);
  assert.deepEqual([audit.rows[1].first_output, audit.rows[1].last_output], [1,3]);
  assert.deepEqual([audit.used,audit.missing,audit.extra],[2,1,1]);
});
test("each side balances with the complete output", () => {
  const audit = mergeUsage(sources,"left",3);
  assert.deepEqual(audit.rows.map(r=>r.kind), ["Matched once","Unmatched","Matched once"]);
  assert.equal(audit.rows.reduce((n,r)=>n+r.uses,0)+audit.missing, sources.length);
  assert.equal(audit.extra,0);
});
