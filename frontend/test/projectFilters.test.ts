import test from "node:test";
import assert from "node:assert/strict";
import { projectCards } from "../lib/projectCards.ts";
import { projectIndex, projectLink, projectOptions, selectProjects } from "../lib/projectFilters.ts";

const base = { description: "College games", githubURL: "" };
const index = projectIndex(projectCards([
  { ...base, name: "Z team", tools: ["R", "C++"], previewURL: "https://example.org/" },
  { ...base, name: "alpha", tools: ["R"], previewURL: "javascript:alert(1)" },
  { ...base, name: "Alpha", tools: ["r", "Rust"], previewURL: "https://example.com/" },
]));
const options = (q: string) => projectOptions(new URLSearchParams(q));
const names = (q: string) => selectProjects(index, options(q)).map(x => x.row.name);

test("keywords intersect across fields and tools match exactly", () => {
  assert.deepEqual(names("q=GAMES+team+C%2B%2B"), ["Z team"]);
  assert.deepEqual(names("tool=Rust"), ["Alpha"]);
  assert.deepEqual(names("tool=r&preview=yes"), ["Z team", "Alpha"]);
  assert.deepEqual(names("tool=unknown"), []);
  assert.equal(index.options.length, 3);
});

test("alphabetical ties preserve original order without changing the source", () => {
  assert.deepEqual(names("sort=name"), ["alpha", "Alpha", "Z team"]);
  assert.deepEqual(names(""), ["Z team", "alpha", "Alpha"]);
});

test("links round trip explicit filters without unrelated query parameters", () => {
  const state = options("q=team%26date&tool=C%2B%2B&preview=yes&sort=name&debug=on");
  const href = projectLink(state);
  assert.equal(href, "/projects?q=team%26date&tool=c%2B%2B&preview=yes&sort=name");
  assert.deepEqual(options(href.split("?")[1]), state);
  assert.equal(projectLink(options("q=a&q=b&tool=+&sort=bogus&preview=no")), "/projects");
  assert.equal(options("q=" + "a".repeat(130)).q.length, 120);
});
