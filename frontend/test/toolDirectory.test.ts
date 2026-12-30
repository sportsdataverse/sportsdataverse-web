import assert from "node:assert/strict";
import test from "node:test";
import { byId, findTools, kitLink, kitNotes, readKit, starters, tools } from "../lib/toolDirectory.ts";

test("directory ids are unique and all tools fit one portable list", () => {
  const ids = tools.map(t => t.id);
  assert.equal(ids.length, 25);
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
  assert.equal(findTools("", "", "Local files", "").length, 5);
});

test("download retains order and points to canonical URLs", () => {
  const notes = kitNotes(["sql", "fields"]);
  assert.match(notes, /1\. \[SQL explorer\]\(https:\/\/www.sportsdataverse.org\/data\/sql\)/);
  assert.match(notes, /2\. \[Field dictionary\]/);
  assert.ok(notes.includes("/data/tools?kit=sql,fields#toolkit"));
});
