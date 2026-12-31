import assert from "node:assert/strict";
import test from "node:test";
import { byId, parseProject, projectFile, changeSteps, findTools, kitLink, kitNotes, readKit, starters, tools } from "../lib/toolDirectory.ts";

test("directory ids are unique and all tools fit one portable list", () => {
  const ids = tools.map(t => t.id);
  assert.equal(ids.length, 51);
  assert.equal(byId.size, ids.length);
  assert.ok(ids.every(id => /^[a-z]+$/.test(id)));
  assert.deepEqual(readKit(new URL(kitLink(ids), "https://example.org").searchParams.get("kit")!), ids);
  for (const s of starters) assert.deepEqual(readKit(s.ids.join(",")), s.ids);
});

test("reject unknown, repeated, empty and oversized kit elements", () => {
  for (const bad of ["catalog,", ["sql", "guide"], "sql,sql", "https://example.org", "a".repeat(513), "constructor", "__proto__"]) {
    assert.equal(readKit(bad), null);
  }
  assert.deepEqual(readKit(undefined), []);
});

test("search intersects keywords, task, source and result", () => {
  assert.equal(findTools("", "", "", "").length, tools.length);
  assert.deepEqual(findTools("  csv   GrOuP ", "Check files", "Local files", "Chart").map(t => t.id), ["summarize"]);
  assert.equal(findTools("nba", "Publish", "", "SQL").length, 0);
  assert.equal(findTools("", "", "Local files", "").length, 15);
});

test("download retains order and points to canonical URLs", () => {
  const notes = kitNotes(["sql", "fields"]);
  assert.match(notes, /1\. \[SQL explorer\]\(https:\/\/www.sportsdataverse.org\/data\/sql\)/);
  assert.match(notes, /2\. \[Field dictionary\]/);
  assert.ok(notes.includes("/data/tools?kit=sql,fields#toolkit"));
});

test("old saved lists upgrade without progress, and progress is excluded from links and Markdown", () => {
  const original = { ids: ["merge", "weights", "validate"], done: ["validate", "merge"] };
  assert.deepEqual(parseProject("merge,weights,validate"), { ...original, done: [] });
  assert.deepEqual(parseProject(projectFile(original)), original);
  assert.equal(kitLink(original.ids), "/data/tools?kit=merge,weights,validate#toolkit");
  assert.ok(!kitNotes(original.ids).includes("done"));
});

test("restore rejects forged progress, duplicates, unknown versions and excessive input", () => {
  const saved = { version: 1, ids: ["merge"], done: [] };
  for (const bad of [{ done: ["weights"] }, { version: 2 }, { ids: ["unknown"] }, { ids: ["merge","merge"] },
    { ids: [] }, { ids: [{}] }, { done: ["merge","merge"] }, { done: false }])
    assert.equal(parseProject(JSON.stringify({ ...saved, ...bad })), null);
  for (const raw of ["", "[]", "null", "{}", "x".repeat(8193), "[", "https://example.org"]) assert.equal(parseProject(raw), null);
  assert.deepEqual(parseProject(JSON.stringify({ ...saved, url: "https://example.org" })), { ids: ["merge"], done: [] });
});

test("reordering keeps marks by id and dropping a step drops only its own mark", () => {
  const before = { ids: ["merge", "joins", "profile"], done: ["merge","profile"] };
  assert.deepEqual(changeSteps(before, ["profile","merge","joins"]).done, before.done);
  assert.deepEqual(changeSteps(before, ["profile","joins"]).done, ["profile"]);
  assert.deepEqual(changeSteps(before, []).done, []);
});
