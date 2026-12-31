import assert from "node:assert/strict";
import test from "node:test";
import { parseCsv } from "../lib/csvProfile.ts";
import { valueDrift, driftCountsCsv } from "../lib/csvDrift.ts";
const a = parseCsv("private\nUniqueAA\nNa\nNa\nNA");
test("distinct values count by exact text and shares use separate nonmissing denominators", () => {
  const r = valueDrift(a,parseCsv("y,z\n1,UniqueAA\n2,SecretBB"),0,1,"NA");
  assert.deepEqual([r.a,r.b,r.newRows,r.lostRows],[3,2,1,2]);
  assert.deepEqual(r.rows.map(row=>row.group),["Shared","Gone","New"]);
  assert.ok(Math.abs(r.distance! - 200/3)<1e-8);
  assert.ok(!/SecretBB|UniqueAA|private/.test(driftCountsCsv(r.rows,0,1)));
});
test("a missing denominator is not the same as identical shares", () => {
  assert.equal(valueDrift(a,a,0,0,"NA").distance,0);
  const r=valueDrift(a,parseCsv("z\nNA"),0,0,"NA");
  assert.equal(r.distance,null);
  assert.ok(r.rows.every(row=>row.change===null));
});
