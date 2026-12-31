import test from "node:test";
import assert from "node:assert/strict";
import { prepareHandoff, packageBytes, readHandoff, writeHandoff } from "../lib/projectHandoff.ts";

const entries = [
  { name: "Internal", project: { ids: ["catalog"], done: [] } },
  { name: "Private", project: { ids: ["reconcile", "profile"], done: ["profile"] } },
];

test("public-only handoff strips local projects, names and notes", async () => {
  const value = prepareHandoff(entries, "private notes", false, true);
  const raw = await writeHandoff(value);
  assert.doesNotMatch(raw, /Internal|Private|private|reconcile/);
  assert.equal(value.projects.length, 1);
  assert.deepEqual(value.slots, []);
  assert.deepEqual(await readHandoff(raw), value);
});

test("stable pairs, exact UTF-8 estimate and accidental corruption checks", async () => {
  const value = prepareHandoff(entries, "Review ✓", true, false);
  assert.deepEqual(value.slots.map(s => s.id), ["input-1", "input-2", "input-3"]);
  const raw = await writeHandoff(value);
  assert.equal(packageBytes(value), Buffer.byteLength(raw));
  assert.equal(await writeHandoff({ suffix: value.suffix, notes: value.notes, version: 2, projects: entries, slots: value.slots }), raw);
  assert.deepEqual(await readHandoff(raw), value);
  await assert.rejects(readHandoff(raw.replace("Review", "Revised")), /Checksum/);
  await assert.rejects(writeHandoff({ ...value, slots: [] }), /slots/);
});

test("unknown tools and extra fields never reach a recipient", async () => {
  const extra = entries.map(e => ({ ...e, source: "unsafe" }));
  await assert.rejects(writeHandoff(prepareHandoff(extra, "", false, false)));
  await assert.rejects(writeHandoff(prepareHandoff([{ name: "Test", project: { ids: ["unknown"], done: [] } }], "", true, true)));
});
