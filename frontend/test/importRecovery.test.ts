import assert from "node:assert/strict";
import test from "node:test";
import { previewPackage, recoveryPlan, restoreReport, writeLibrary } from "../lib/importRecovery.ts";
import { backupText } from "../lib/libraryBackup.ts";
import { prepareHandoff, writeHandoff } from "../lib/projectHandoff.ts";
import { projectFile } from "../lib/toolDirectory.ts";

const saved = { name: "Season", project: { ids: ["catalog"], done: [] } };
const incoming = { name: "season", project: { ids: ["research"], done: ["research"] } };
const paired = { name: "Pair", project: { ids: ["drift"], done: [] } };
const transfer = prepareHandoff([incoming, paired], "Notes", true, false);
const snapshot = JSON.stringify([saved]);

test("Preview legacy edits without downgrading invalid checksums", async () => {
  assert.equal((await previewPackage("catalog,profile")).transfer.slots.length, 1);
  assert.deepEqual((await previewPackage(projectFile(incoming.project))).transfer.projects[0].project.done, ["research"]);
  assert.deepEqual((await previewPackage(backupText([paired]))).transfer.projects, [paired]);
  const raw = await writeHandoff(transfer);
  assert.deepEqual((await previewPackage(raw)).transfer, transfer);
  await assert.rejects(previewPackage(raw.replace("Notes", "Changed")), /Checksum/);
  await assert.rejects(previewPackage('{"version":1,"ids":["catalog"],"done":[],"checksum":"bad"}'));
});

test("Resolve collisions without overwriting existing or pending names", () => {
  const copy = { ...incoming, name: "season (2)" };
  const plan = recoveryPlan(snapshot, { ...transfer, projects: [...transfer.projects, copy] }, new Map([["Pair", "Skip"]]));
  assert.equal(plan.selected[0].entry.name, "season (3)");
  assert.equal(plan.slots.length, 0);
  assert.deepEqual(restoreReport(plan, true), { restored: ["season (3)", "season (2)"], skipped: ["Pair"], failed: [] });
  assert.deepEqual(restoreReport(plan, false).failed, ["season (3)", "season (2)"]);
  const full = Array.from({ length: 12 }, (_, i) => ({ ...saved, name: "local " + i }));
  assert.match(recoveryPlan(JSON.stringify(full), transfer, new Map()).issue, /12 saved projects/);
  assert.throws(() => recoveryPlan("broken", transfer, new Map()), /unreadable/);
});

test("One write or none, undo restores replacements and refuses later edits", () => {
  const plan = recoveryPlan(snapshot, transfer, new Map([["season", "Replace"]]));
  assert.equal(plan.slots.length, 2);
  let state: string | null = snapshot, writes = 0;
  const storage = { getItem: () => state, setItem: (_: string, value: string) => { state = value; writes++; }, removeItem: () => { state = null; } };
  assert.throws(() => writeLibrary({ ...storage, setItem: () => { throw new Error("quota"); } }, plan), /quota/);
  assert.equal(state, snapshot);
  writeLibrary(storage, plan);
  assert.equal(writes, 1);
  assert.deepEqual(JSON.parse(state!), [{ name: "Season", project: incoming.project }, paired]);
  writeLibrary(storage, plan, true);
  assert.equal(state, snapshot);
  state = "[]";
  assert.throws(() => writeLibrary(storage, plan, true), /changed/);
  assert.throws(() => writeLibrary(storage, plan), /changed/);
  assert.equal(state, "[]");
  state = null;
  const empty = recoveryPlan(null, transfer, new Map());
  writeLibrary(storage, empty);
  writeLibrary(storage, empty, true);
  assert.equal(state, null);
});
