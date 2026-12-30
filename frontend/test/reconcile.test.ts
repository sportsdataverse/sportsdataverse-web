import test from "node:test";
import assert from "node:assert/strict";
import { parseCsv } from "../lib/csvProfile.ts";
import { diffCsv, reconcile, sampleVersions } from "../lib/reconcile.ts";

test("file order, key names and column order can differ", () => {
  const [a, b] = sampleVersions.map(parseCsv);
  const result = reconcile(a, b, 0, 0);
  assert.deepEqual(result.counts, {
    Added: 1, Removed: 1, Changed: 1, Unchanged: 1, Ambiguous: 3, "Missing key": 1, "Key only": 0,
  });
  assert.deepEqual(result.added, ["final"]);
  assert.deepEqual(result.removed, ["arena"]);
  assert.deepEqual(result.shared.map(c => [c.field, c.changes]), [["team", 0], ["points", 1]]);
  assert.deepEqual(result.rows[0], {
    key: "001", before: 1, after: 2, status: "Changed", changes: 1, first: { field: "points", from: "89", to: "91" },
  });
});

test("non-key fields compare as exact text including blank values and quoted line breaks", () => {
  const result = reconcile(parseCsv('name,id,total\n"Up\nnorth",01,\nA,1,2'), parseCsv('name,total,id\n"Up\nnorth ",0,01\nA,2,1'), 1, 2);
  assert.equal(result.counts.Changed, 1);
  assert.equal(result.counts.Unchanged, 1);
  assert.equal(result.rows[0].changes, 2);
  assert.equal(result.rows[0].first?.field, "name");
  assert.deepEqual(result.shared.map(c => c.changes), [1, 1]);
});

test("a key match alone gives no evidence of unchanged data", () => {
  const result = reconcile(parseCsv("id,x\nA,4\n a,9\nx,2"), parseCsv("x,id\nA,4\na,9\nX,2"), 0, 0);
  assert.deepEqual(result.rows.map(r => r.status), ["Key only", "Removed", "Removed", "Added", "Added"]);
  assert.equal(result.shared.length, 0);
  assert.equal(result.rows[0].changes, null);
});

test("each source row is accounted for once, including unmatched duplicate keys and blanks", () => {
  for (const left of ["a,a,b, ,b", "d,f,g, ,a", "0,00,1,1,2"]) {
    for (const right of ["c,d,c,b,b", "a,a,f,f,d", "00,1, ,2,0"]) {
      const file = (s: string) => parseCsv("id\n" + s.replaceAll(",", "\n"));
      const report = reconcile(file(left), file(right), 0, 0);
      for (const side of ["before", "after"] as const)
        assert.deepEqual(report.rows.map(r => r[side]).filter(Boolean).sort(), [1, 2, 3, 4, 5]);
      for (const r of report.rows) {
        const matches = (s: string) => s.split(",").filter(k => k === r.key).length;
        const l = matches(left), h = matches(right);
        assert.equal(r.status, !r.key.trim() ? "Missing key" : Math.max(l, h) > 1 ? "Ambiguous" :
          !l ? "Added" : !h ? "Removed" : "Key only");
      }
    }
  }
});

test("filtered exports omit values by default and guard field names and opted-in values", () => {
  const result = reconcile(parseCsv("id,=foo\n@id, -danger\n002,x"), parseCsv("id,=foo\n@id,+value"), 0, 0);
  const changes = result.rows.filter(r => r.status === "Changed");
  const redacted = diffCsv(changes, false);
  assert.match(redacted, /"'=foo"/);
  assert.doesNotMatch(redacted, /@id|danger|value|002/);
  const full = parseCsv(diffCsv(changes, true));
  assert.deepEqual(full.rows, [["Changed", "1", "1", "1", "'=foo", "'@id", "' -danger", "'+value"]]);
});

test("large duplicate groups stay bounded by input size", () => {
  const sheet = parseCsv("id\n" + "a\n".repeat(20000));
  const result = reconcile(sheet, sheet, 0, 0);
  assert.equal(result.rows.length, 40000);
  assert.equal(result.counts.Ambiguous, 40000);
})
