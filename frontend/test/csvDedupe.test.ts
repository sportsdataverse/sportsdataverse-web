import assert from "node:assert/strict";
import test from "node:test";
import { parseCsv } from "../lib/csvProfile.ts";
import { dedupe, dedupeExport, example, policies, winner, type Settings } from "../lib/csvDedupe.ts";

const options: Settings = { key: 0, second: 1, policy: "Most complete", trim: false, marker: "NA" };
function scan(data: string, patch: Partial<Settings> = {}) {
  const sheet = parseCsv(data);
  const report = dedupe(sheet, { ...options, ...patch });
  if (!report.repeats) throw Error(report.error);
  return { report, sheet };
}

test("composite keys isolate seasons, preserve incomplete records and compare all original fields", () => {
  const { report } = scan(example);
  assert.equal(report.retained, 5);
  assert.equal(report.removed, 2);
  assert.equal(report.conflicts, 1);
  assert.deepEqual(report.incomplete, [7]);
  assert.deepEqual(report.repeats.map(g => g.changed), [[3], []]);
  assert.deepEqual(report.repeats.map(g => g.suggested), [3, 2]);
  assert.equal(scan(example, { second: -1 }).report.retained, 4);
  assert.match(dedupe(parseCsv(example), { ...options, second: 0 }).error!, /different keys/);
});

test("keys preserve leading zeros, case, embedded separators and blank rows", () => {
  const data = 'id,event\n01,A\n1,A\n01,a\n 01 ,A\n,1\n,1\nNA,1\n"1,A",B\n1,"A,B"\n__proto__,constructor';
  const exact = scan(data).report;
  assert.equal(exact.retained, 10);
  assert.deepEqual(exact.incomplete, [5,6,7]);
  const trimmed = scan(data, { trim: true }).report;
  assert.equal(trimmed.retained, 9);
  assert.deepEqual(trimmed.repeats[0].changed, [0]);
});

test("overrides cannot select a record from another group and decisions never include source fields", () => {
  const { sheet, report } = scan(example);
  const picks = new Map([[1,1], [2,3]]);
  assert.equal(winner(report.repeats[1], picks), 2);
  const kept = parseCsv(dedupeExport(sheet, report, picks, "Retained").csv!);
  const removed = parseCsv(dedupeExport(sheet, report, picks, "Removed").csv!);
  assert.deepEqual(kept.rows, [0,1,3,5,6].map(i => sheet.rows[i]));
  assert.deepEqual(removed.rows, [sheet.rows[2], sheet.rows[4]]);
  const log = dedupeExport(sheet, report, picks, "Decisions").csv!;
  assert.doesNotMatch(log, /Bay|West|Grove/);
  assert.deepEqual(parseCsv(log).rows.map(row => row[2]), ["1","2","1","4","2","6","7"]);
  assert.match(log, /3,1,1,manual/);
  assert.match(log, /7,,7,incomplete key/);
});

test("policies agree with a direct scan of eligible source records", () => {
  const data = "id,season,score\n" + Array.from({ length: 90 }, (_, i) =>
    [i % 9 === 0 ? "" : i % 7, i % 3, i % 4 ? 0 : "NA"].join(",")).join("\n");
  for (const policy of policies) for (const second of [1, -1]) {
    const { sheet, report } = scan(data, { policy, second });
    const log = parseCsv(dedupeExport(sheet, report, new Map(), "Decisions").csv!);
    sheet.rows.forEach((row, i) => {
      const candidates = sheet.rows.map((r, j) => ({ r, j })).filter(({ r, j }) =>
        row[0] ? r[0] === row[0] && (second === -1 || r[1] === row[1]) : i === j);
      const expected = policy === "First" ? candidates[0] : policy === "Last" ? candidates.at(-1)!
        : candidates.find(({ r }) => r[2] !== "NA") ?? candidates[0];
      assert.equal(Number(log.rows[i][2]), expected.j + 1);
    });
  }
});

test("safe exports distinguish protected formulas, preserve multiline values and guard size limits", () => {
  const { sheet, report } = scan("=id,season,v\n=1,2025,\"a\nb\"\n'=1,2025,@x");
  const output = parseCsv(dedupeExport(sheet, report, new Map(), "Retained").csv!);
  assert.equal(output.headers[0], "'=id");
  assert.deepEqual(output.rows, [["'=1","2025","a\nb"],["''=1","2025","'@x"]]);
  const long = scan("id,season\n=" + "x".repeat(16383) + ",2025");
  assert.match(dedupeExport(long.sheet, long.report, new Map(), "Retained").error!, /16,384/);
  const huge = scan("id,season,memo\n" + Array.from({ length: 46 }, (_, i) =>
    i + ",2025," + "あ".repeat(16000)).join("\n"));
  assert.match(dedupeExport(huge.sheet, huge.report, new Map(), "Retained").error!, /2 MiB/);
});
