import assert from "node:assert/strict";
import test from "node:test";
import { parseCsv } from "../lib/csvProfile.ts";
import { checkJoin, joinAudit, joinReport, planJoin, sampleJoin } from "../lib/joinPlan.ts";

const [left, right] = sampleJoin.map(parseCsv);
const simple = planJoin(left, right, [0], [0], "");
const combined = planJoin(left, right, [0, 1], [0, 1], "");

test("matched source counts differ from expanded pairs, and incomplete rows survive outer joins", () => {
  assert.deepEqual(simple.output, { Inner: 7, Left: 9, Right: 9, Full: 11 });
  assert.deepEqual(simple.left, { rows: 7, matched: 5, repeatedKeys: 2, missing: [6], unmatched: 2, fields: ["team"] });
  assert.deepEqual(simple.right, { rows: 6, matched: 4, repeatedKeys: 1, missing: [5], unmatched: 2, fields: ["code"] });
  assert.equal(simple.counts["Many to many"], 1);
  assert.equal(simple.counts["Many to one"], 1);
  assert.deepEqual(simple.groups[0], {
    values: ["A"], left: 2, right: 2, matches: 4, relation: "Many to many", leftRow: 1, rightRow: 1,
  });
});

test("a second field disambiguates the practice lookup and the marker applies on both sides", () => {
  assert.deepEqual(combined.output, { Inner: 5, Left: 7, Right: 7, Full: 9 });
  assert.equal(combined.counts["Many to many"], 0);
  const marked = planJoin(left, right, [0, 1], [0, 1], "NA");
  assert.deepEqual(marked.output, { Inner: 4, Left: 7, Right: 7, Full: 10 });
  assert.deepEqual(marked.right.missing, [5, 6]);
  assert.throws(() => planJoin(left, right, [0, 0], [0, 1], ""));
  assert.throws(() => planJoin(left, right, [0], [0, 1], ""));
});

test("tuple boundaries, letter case, spaces and padded codes are significant", () => {
  const first = parseCsv('x,y\n"1,2",3\na,01\nb, 1\nX,1\nA,NA\nA,na');
  const second = parseCsv('x,y\n1,"2,3"\na,1\nb,1\nx,1\nA,NA\nA,na');
  const report = planJoin(first, second, [0, 1], [0, 1], "NA");
  assert.equal(report.output.Inner, 1);
  assert.deepEqual(report.left.missing, [5]);
  assert.deepEqual(report.groups[0].values, ["A", "na"]);
});

test("frequency estimates agree with a nested row comparison across joins, nulls and duplicates", () => {
  const variants = ["aab", "acd", "00a", "d d", "   ", "b12", "cab", "bad", "999"];
  for (const a of variants) for (const b of variants) for (const marker of ["", "a"]) {
    const sheet = (s: string) => parseCsv("id\n" + s.split("").join("\n"));
    const plan = planJoin(sheet(a), sheet(b), [0], [0], marker);
    const l = new Set<number>(), r = new Set<number>();
    let n = 0;
    for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) {
      if (a[i] === b[j] && a[i].trim() && a[i] !== marker) {
        n++;
        l.add(i);
        r.add(j);
      }
    }
    assert.deepEqual(plan.output, {
      Inner: n, Left: n + a.length - l.size, Right: n + b.length - r.size,
      Full: n + a.length + b.length - l.size - r.size,
    });
  }
});

test("relationship rules cover every filled key including keys without matches", () => {
  assert.equal(checkJoin(simple, "Inner", "One to one", "7").warnings.length, 2);
  assert.equal(checkJoin(simple, "Inner", "Allow repeats", "7").warnings.length, 0);
  assert.equal(checkJoin(combined, "Left", "Many to one", "7").warnings.length, 0);
  assert.match(checkJoin(combined, "Right", "One to many", "7").warnings[0], /left keys/);
  const orphan = planJoin(parseCsv("id\na"), parseCsv("id\na\nb\nb"), [0], [0], "");
  assert.match(checkJoin(orphan, "Inner", "Many to one", "7").warnings[0], /right keys/);
  const empty = planJoin(parseCsv("id\n "), parseCsv("id\n "), [0], [0], "");
  assert.match(checkJoin(empty, "Left", "Many to one", "7").warnings[0], /No keys/);
});

test("budget checks use selected output and reject invalid or unsafe limits", () => {
  assert.match(checkJoin(combined, "Full", "Many to one", "8").warnings[0], /budget/);
  for (const limit of ["", "0", "1.5", "1e7", "-1", "9007199254740992"])
    assert.equal(checkJoin(combined, "Full", "Many to one", limit).cap, null);
});

test("both exports exclude keys, retain settings and account for missing records", () => {
  const file = parseCsv("team\nprivate\nprivate\n ");
  const plan = planJoin(file, file, [0], [0], "");
  const check = checkJoin(plan, "Full", "One to one", "1");
  const report = joinReport(plan, check), audit = joinAudit(plan.groups);
  assert.doesNotMatch(report + audit, /private/);
  assert.deepEqual(JSON.parse(report).selected, check);
  assert.equal(JSON.parse(report).right.missing, 1);
  assert.deepEqual(parseCsv(audit).rows[0], ["Many to many", "2", "2", "4", "1", "1"]);
});

test("large late groups sort first and asymmetric outer joins retain the appropriate rows", () => {
  const a = parseCsv("id\nsingle\nx\nx\nx\ny");
  const b = parseCsv("id\nz\nsingle\nx\nx\nz");
  const result = planJoin(a, b, [0], [0], "");
  assert.equal(result.groups[0].matches, 6);
  assert.equal(result.groups[0].leftRow, 2);
  assert.equal(result.groups[0].rightRow, 3);
  assert.deepEqual(result.output, { Inner: 7, Left: 8, Right: 9, Full: 10 });
});

test("large identical inputs use one group for 400 million pairs", () => {
  const file = parseCsv("team\n" + "a\n".repeat(20000));
  const plan = planJoin(file, file, [0], [0], "");
  assert.equal(plan.groups.length, 1);
  assert.equal(plan.output.Inner, 400000000);
})
