import test from "node:test";
import assert from "node:assert/strict";
import { impactRows, retentionImpact } from "../lib/retentionImpact.ts";

const data = [["", "NA", "  "], ["1", "A", "NA"], ["1", "B", "NA"]];
const choices = (keep: number) => retentionImpact(data, 3, "NA", [
  { id: 7, keep, changed: [0,1,2], members: [{ row: 1 }, { row: 2 }, { row: 3 }] },
]);

test("a blank winner counts once across fields and dropped alternatives are distinct", () => {
  const { columns, affectedGroups } = choices(1);
  assert.equal(affectedGroups, 1);
  assert.deepEqual(columns.map(c => c.otherValues), [1,2,0]);
  assert.deepEqual(impactRows(columns, "Recoverable blanks").map(c => c.firstGap), [7,7]);
  assert.deepEqual(impactRows(columns, "Missing codes only").map(c => c.column), [3]);
  assert.equal(impactRows(columns, "Competing values")[0].firstConflict, 7);
});

test("changing winner resolves both blanks but retains the competing field", () => {
  const { columns, affectedGroups } = choices(2);
  assert.equal(affectedGroups, 0);
  assert.deepEqual(impactRows(columns, "Recoverable blanks"), []);
  assert.deepEqual(columns.map(c => c.otherValues), [0,1,0]);
  assert.equal(columns[1].competing, 1);
});
