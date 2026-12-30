import test from "node:test";
import assert from "node:assert/strict";
import { combineProjects, maxProjects, projectName, readShelf } from "../lib/projectShelf.ts";
import { byId, starters, kitNotes, kitLink } from "../lib/toolDirectory.ts";

const project = { ids: ["form", "series"], done: ["series"] };
const entry = { name: "Away review", project };
const read = (input: unknown) => readShelf(JSON.stringify(input));

test("distinct names survive a local round trip without leaking into shared files", () => {
  assert.deepEqual(readShelf(null), []);
  assert.deepEqual(read([entry, { name: "other", project }]), [entry, { name: "other", project }]);
  assert.doesNotMatch(kitNotes(project.ids) + kitLink(project.ids), /Away review|done/);
  assert.equal(projectName("  Home    splits "), "Home splits");
});

test("reject ambiguous or invalid labels and malformed data", () => {
  for (const name of [" AWAY   review ", "away review", "x".repeat(49), " ", "fake\u202Eproject", null]) {
    assert.equal(read([entry, { name, project }]), null);
  }
  assert.equal(readShelf("{"), null);
  assert.equal(readShelf(" ".repeat(65537)), null);
  assert.equal(read([{ name: "a", project: { ...project, done: ["stack"] } }]), null);
  assert.equal(read([{ name: "a", project: { ...project, ids: ["unknown"] } }]), null);
  assert.equal(read([null]), null);
});

test("the project limit does not discard entries", () => {
  const list = Array.from({ length: maxProjects }, (_, i) => ({ ...entry, name: "Entry " + i }));
  assert.deepEqual(read(list), list);
  assert.equal(read([...list, entry]), null);
});

test("combining is stable, retains both sets of marks and does not mutate the inputs", () => {
  const current = { ids: ["budget", "form"], done: ["form"] };
  const merged = combineProjects(current, project);
  assert.deepEqual(merged, { ids: ["budget", "form", "series"], done: ["form", "series"] });
  assert.deepEqual(combineProjects(merged, project), merged);
  assert.deepEqual(current.done, ["form"]);
  assert.deepEqual(project.ids, ["form", "series"]);
});

test("the new starters cover all seven new tools and retain existing tools", () => {
  const ids = starters.filter(s => ["Preview a matchup", "Prepare a season file"].includes(s.name)).flatMap(s => s.ids);
  for (const id of ["form", "series", "difficulty", "margins", "reshape", "gaps", "stack", "research", "validate"]) {
    assert.ok(byId.has(id) && ids.includes(id));
  }
});
