import assert from "node:assert/strict";
import test from "node:test";
import { commonOpponents, opponentsCsv } from "../lib/commonOpponents.ts";
import { pairGames } from "../lib/opponentPairs.ts";

test("matched archive, exports and exclusions reconcile with the restricted sample", () => {
  const r = commonOpponents({from:"2024-12-01",venue:"Same role",rest:"Same band",strength:".500 or better",days:"60"})!;
  const {pairs,excluded} = r.matching;
  assert.ok(pairs.length > 1);
  assert.equal(new Set(pairs.flatMap(p=>[p.a.ref,p.b.ref])).size,2*pairs.length);
  assert.equal(2*pairs.length + [...excluded.values()].reduce((a,b)=>a+b,0),r.one.count+r.two.count);
  for (const {a,b,days} of pairs) {
    assert.ok(a.date>=r.rules.from && b.date>=r.rules.from && a.rest !== "Unknown");
    assert.ok(days<=60 && a.rest === b.rest && a.side === b.side && a.opponent === b.opponent);
  }
  assert.deepEqual(commonOpponents(r.query())!.matching,r.matching);
  const reverse = commonOpponents(r.query({team:"NY",other:"BOS"}))!;
  assert.equal(r.matching.gap! + reverse.matching.gap!,0);
  const csv = opponentsCsv(r.query({detail:"pairs"}))!;
  assert.equal(csv.split("\r\n").length,pairs.length+1);
  assert.ok(csv.includes(pairs[0].a.ref) && csv.includes(r.source.sha256));
  assert.ok(opponentsCsv(r.query({detail:"weights"}))!.includes("first_effective_n"));
});

test("ties use stable references and each unmatched game has one reason", () => {
  const g = (ref:string, code:string, date:string) => ({ref,code,season:2025,opponent:"C",side:"Home",date,scored:1,allowed:0});
  const a = [g("z","A","2025-01-01"),g("b","A","2025-01-03")], b = [g("c","B","2025-01-02")];
  const result = pairGames([{code:"C",a,b}],[a[0],b[0],a[1]],"2025-01-03",commonOpponents({days:"1"})!.rules);
  assert.equal(result.pairs[0].a.ref,"b");
  assert.equal(result.excluded.get("Counterpart already paired"),1);
});

test("ambiguous and impossible rules fail closed, empty sets offer no manifest", () => {
  for (const q of ["days=1&days=1","days=-1","days=367","rest=New","venue=Both","strength=all","from=2025-02-30","from=2025-06-01&through=2025-03-01"]) {
    assert.equal(commonOpponents(new URLSearchParams(q)),null);
  }
  assert.equal(opponentsCsv(new URLSearchParams("detail=pairs&days=0")),null);
});
