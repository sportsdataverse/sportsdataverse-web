import test from "node:test";
import assert from "node:assert/strict";
import { roleCapacity, templates, type Pattern } from "../lib/roleCapacity.ts";

test("one hybrid cannot fill two roles even with surplus centers", () => {
  const t = roleCapacity(["G","F","GF","C","C"],"2-2-1",1);
  assert.equal(t.covered,false);
  assert.equal(t.shortage,1);
  assert.equal(t.tightest,"G+F");
  assert.equal(t.removals,null);
  const u = roleCapacity(["G","F","GF","C","C","GFC"],"2-2-1",1);
  assert.equal(u.removals,1);
  assert.equal(u.capacity,1);
  assert.equal(roleCapacity(["C"],"2-3-0",1).groups.length,3);
});

test("depth and shortage match direct enumeration of hybrid assignments", () => {
  const repeat = (n:number, role:string) => Array<string>(n).fill(role);
  for (const p of Object.keys(templates) as Pattern[]) {
    const [g,f,c] = templates[p];
    for (let guards=0;guards<=6;guards++) for (let forwards=0;forwards<=6;forwards++) {
      const levels = [0,1,2,3].map(h=>[guards+h,forwards+3-h,3]);
      const slots = [g,f,c];
      const capacity = Math.max(...levels.map(row=>Math.min(...row.map((v,i)=>Math.floor(v/slots[i])))));
      const shortage = Math.min(...levels.map(row=>row.reduce((s,v,i)=>s+Math.max(0,2*slots[i]-v),0)));
      const t = roleCapacity([...repeat(guards,"G"),...repeat(forwards,"F"),...repeat(3,"GF"),...repeat(3,"C")],p,2);
      assert.equal(t.capacity,capacity);
      assert.equal(t.shortage,shortage);
    }
  }
});
