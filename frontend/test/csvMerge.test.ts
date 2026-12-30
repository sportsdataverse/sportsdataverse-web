import assert from "node:assert/strict";
import test from "node:test";
import { parseCsv } from "../lib/csvProfile.ts";
import { mergeCsv, mergeLimits, type MergeOptions } from "../lib/csvMerge.ts";
import { operations, planJoin, sampleJoin } from "../lib/joinPlan.ts";

const sheets = { left: parseCsv(sampleJoin[0]), right: parseCsv(sampleJoin[1]) };
const single = planJoin(sheets.left, sheets.right, [0], [0], "");
const composite = planJoin(sheets.left, sheets.right, [0, 1], [0, 1], "NA");
const defaults: MergeOptions = { left: [2], right: [2], trace: true, operation: "Left", contract: "Many to one" };

test("unresolved repeat keys block a lookup until explicitly allowed", () => {
  assert.match(mergeCsv(sheets, single, defaults).error!, /right keys must be unique/);
  const result = mergeCsv(sheets, single, { ...defaults, contract: "Allow repeats" });
  assert.ok(result.csv);
  assert.deepEqual(parseCsv(result.csv).rows.slice(0, 4), [
    ["1", "1", "88", "Kai"], ["1", "2", "88", "Ari"], ["2", "1", "95", "Kai"], ["2", "2", "95", "Ari"],
  ]);
});

test("per-side selection leaves key matching intact and null keys separate", () => {
  const result = mergeCsv(sheets, composite, { ...defaults, operation: "Full" });
  assert.ok(result.csv);
  assert.equal(result.bytes, Buffer.byteLength(result.csv));
  const sheet = parseCsv(result.csv);
  assert.deepEqual(sheet.headers, ["left_row", "right_row", "L3_points", "R3_coach"]);
  assert.equal(sheet.rows.length, 10);
  assert.deepEqual(sheet.rows.slice(3), [
    ["4", "3", "80", "Sam"], ["5", "", "77", ""], ["6", "", "90", ""], ["7", "", "89", ""],
    ["", "4", "", "Jo"], ["", "5", "", "Rae"], ["", "6", "", "Kim"],
  ]);
  const projected = mergeCsv(sheets, composite, { ...defaults, trace: false, left: [] });
  assert.deepEqual(parseCsv(projected.csv!).headers, ["R3_coach"]);
});

test("exact output pairs match a nested reference for four joins and different null markers", () => {
  for (const marker of ["", "NA"]) {
    for (const operation of operations) {
      const plan = planJoin(sheets.left, sheets.right, [0], [0], marker);
      const result = mergeCsv(sheets, plan, { ...defaults, operation, contract: "Allow repeats" });
      const pairs: { left: number | null; right: number | null }[] = [];
      sheets.left.rows.forEach(([key], i) => {
        const prior = pairs.length;
        sheets.right.rows.forEach(([code], j) => {
          if (key.trim() && key !== marker && key === code) pairs.push({ left: i + 1, right: j + 1 });
        });
        if (prior === pairs.length && ["Left", "Full"].includes(operation)) pairs.push({ left: i + 1, right: null });
      });
      if (["Right", "Full"].includes(operation)) sheets.right.rows.forEach((_, j) => {
        if (!pairs.some(pair => pair.right === j + 1)) pairs.push({ left: null, right: j + 1 });
      });
      assert.deepEqual(result.sources, pairs);
    }
  }
});

test("abbreviated and formula-like headers stay distinct and text exports safely", () => {
  const header = "a".repeat(119);
  const file = parseCsv('=id,' + header + 'a,' + header + 'b\n001,"@x\ny", -calc');
  const result = mergeCsv({ left: file, right: file }, planJoin(file, file, [0], [0], ""),
    { ...defaults, left: [0, 1, 2], right: [0], trace: false });
  assert.ok(result.csv);
  const out = parseCsv(result.csv);
  assert.equal(out.headers.length, 4);
  assert.deepEqual(out.rows[0], ["001", "'@x\ny", "' -calc", "001"]);
});

test("zero fields, no matches and wide joins cannot produce an export", () => {
  assert.match(mergeCsv(sheets, composite, { ...defaults, left: [], right: [] }).error!, /Select at least/);
  const noMatches = planJoin(sheets.left, sheets.right, [0], [1], "");
  assert.match(mergeCsv(sheets, noMatches, defaults).error!, /No keys matched/);
  const indexes = Array.from({ length: 50 }, (_, i) => i);
  assert.match(mergeLimits(composite, { ...defaults, left: indexes, right: indexes }).warnings[0], /100 columns/);
});

test("400 million theoretical pairs and oversized cell counts are rejected before expansion", () => {
  const file = parseCsv("id\n" + "x\n".repeat(20000));
  const massive = planJoin(file, file, [0], [0], "");
  const opts: MergeOptions = { ...defaults, left: [0], right: [0], contract: "Allow repeats" };
  assert.match(mergeCsv({ left: file, right: file }, massive, opts).error!, /budget/);
  const wide = parseCsv("id,a,b,c,d,e,f,g,h,i\n" + "x,1,2,3,4,5,6,7,8,9\n".repeat(20000));
  const small = parseCsv("id\nx");
  const plan = planJoin(wide, small, [0], [0], "");
  assert.match(mergeCsv({ left: wide, right: small }, plan,
    { ...opts, left: [0,1,2,3,4,5,6,7,8,9] }).error!, /200,000/);
});

test("keys preserve padding and an apostrophe cannot push a data cell beyond the parser limit", () => {
  const left = parseCsv("id,text\n01,=" + "x".repeat(16383) + "\n1,y");
  const right = parseCsv("id\n01");
  const plan = planJoin(left, right, [0], [0], "");
  const opts: MergeOptions = { ...defaults, operation: "Inner", left: [0], right: [0] };
  assert.deepEqual(mergeCsv({ left, right }, plan, opts).sources, [{ left: 1, right: 1 }]);
  assert.match(mergeCsv({ left, right }, plan, { ...opts, left: [1] }).error!, /16,384/);
});

test("UTF-8 byte check refuses partial output after expansion", () => {
  const left = parseCsv("id\n" + "x\n".repeat(1000));
  const right = parseCsv("id,text\nx," + "球".repeat(800));
  const result = mergeCsv({ left, right }, planJoin(left, right, [0], [0], ""),
    { ...defaults, left: [0], right: [1] });
  assert.match(result.error!, /2 MiB/);
  assert.equal(result.csv, undefined);
});
