import assert from "node:assert/strict";
import test from "node:test";
import { backupText, planRestore, readBackup } from "../lib/libraryBackup.ts";
import { maxProjects, readShelf } from "../lib/projectShelf.ts";
import { starters, tools } from "../lib/toolDirectory.ts";

const local = { name: "Study", project: { ids: ["form", "series"], done: ["form"] } };
const imported = { name: "STUDY", project: { ids: ["series", "history"], done: ["series"] } };
const extra = { name: "Check", project: { ids: ["pivot"], done: [] } };

test("the full library with every step and mark fits the file cap", () => {
  const ids = tools.map(t => t.id);
  const entries = Array.from({ length: maxProjects }, (_, i) => ({
    name: i + "籃".repeat(46), project: { ids, done: ids },
  }));
  const raw = backupText(entries);
  assert.ok(new TextEncoder().encode(raw).length <= 65536);
  assert.deepEqual(readBackup(raw), entries);
  assert.deepEqual(readShelf(JSON.stringify(readBackup(raw))), entries);
});

test("reject damaged, ambiguous or foreign files and unrecognized steps", () => {
  for (const raw of ["", "{", "[]", " ".repeat(65537), JSON.stringify([local]), backupText([]),
    backupText([local, imported]), backupText([local]).replace('"version": 1', '"version": 2'),
    backupText([imported]).replace("history", "missing"),
    backupText([{ name: "x", project: { ids: ["series"], done: ["form"] } }])])
    assert.equal(readBackup(raw), null);
});

test("default import preserves local projects, appends new names and reports skipped progress", () => {
  const p = planRestore([local], [imported, extra], "Keep local");
  assert.deepEqual(p.result, [local, extra]);
  assert.deepEqual([p.added, p.kept, p.updated, p.excess], [1, 1, 0, 0]);
  assert.deepEqual(p.rows[0], { name: "STUDY", action: "Skip", steps: 2, complete: 1 });
});

test("combination keeps order and marks, replacement keeps the local name, neither mutates inputs", () => {
  const p = planRestore([local], [imported], "Combine steps");
  assert.deepEqual(p.result[0].project, { ids: ["form", "series", "history"], done: ["form", "series"] });
  assert.equal(p.rows[0].complete, 2);
  assert.equal(p.updated, 1);
  const r = planRestore([local], [imported], "Use backup");
  assert.deepEqual(r.result, [{ name: local.name, project: imported.project }]);
  assert.equal(local.project.ids.length, 2);
});

test("capacity is checked after resolving collisions, without deleting other projects", () => {
  const entries = Array.from({ length: maxProjects }, (_, i) => ({ ...local, name: String(i) }));
  assert.equal(planRestore(entries, [extra], "Keep local").excess, 1);
  const p = planRestore(entries, [{ ...extra, name: "0" }], "Use backup");
  assert.equal(p.excess, 0);
  assert.deepEqual(p.result.slice(1), entries.slice(1));
});

test("new starters cover seven new tools", () => {
  const ids = starters.filter(s => ["Review a game day", "Compare deliveries"].includes(s.name)).flatMap(s => s.ids);
  for (const id of ["trips", "rematches", "scoreboard", "history", "pivot", "dedupe", "drift"]) assert.ok(ids.includes(id));
});
