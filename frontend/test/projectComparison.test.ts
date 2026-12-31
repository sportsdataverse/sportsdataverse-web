import assert from "node:assert/strict";
import test from "node:test";
import { compareProjects, compareView, comparisonCsv, displacement, refineSteps, reorderLibrary, views } from "../lib/projectComparison.ts";
import { changeSteps, findTools, starters } from "../lib/toolDirectory.ts";
import { csv, workspaceCsv } from "../lib/csvRows.ts";
import { readShelf } from "../lib/projectShelf.ts";

const selected = { ids: ["calendar", "profile", "workload"], done: ["calendar"] };
const other = { ids: ["profile", "matrix", "calendar", "workload"], done: ["profile"] };

test("new tasks appear in their respective discovery paths", () => {
  for (const [query, id, task, source] of [
    ["filter csv", "filter", "Check files", "Local files"],
    ["distribution", "distribution", "Check files", "Local files"],
    ["nba matrix", "matrix", "Compare teams", "Public data"],
    ["nba calendar", "calendar", "Compare teams", "Public data"],
    ["api workload", "workload", "Learn", "Practice data"],
  ]) {
    assert.ok(findTools(query, task, source, "CSV").some(t => t.id === id));
    assert.ok(starters.some(s => s.ids.includes(id)));
  }
});

test("comparison is stable, and merging marks only updates shared selected steps", () => {
  const { rows, combined } = compareProjects(selected, other);
  assert.deepEqual(combined.ids, ["calendar", "profile", "workload", "matrix"]);
  assert.deepEqual(rows.map(r => r.id), combined.ids);
  assert.deepEqual(changeSteps(combined, selected.ids), { ids: selected.ids, done: ["calendar", "profile"] });
  assert.deepEqual(selected.done, ["calendar"]);
  assert.deepEqual(other.done, ["profile"]);
});

test("each comparison view distinguishes absent, open, moved and completed steps", () => {
  const { rows } = compareProjects(selected, other);
  assert.deepEqual(views.map(v => compareView(rows, v).length), [4, 3, 0, 1, 2, 3, 1]);
  assert.deepEqual(compareView(rows, "Unfinished in both").map(r => r.id), ["workload"]);
  assert.deepEqual(compareView(compareProjects(other, selected).rows, "Selected only").map(r => r.id), ["matrix"]);
});

test("unrelated steps never transfer completion, even at the same position", () => {
  const otherOnly = { ids: ["filter"], done: ["filter"] };
  const { rows, combined } = compareProjects(selected, otherOnly);
  assert.deepEqual(compareView(rows, "Shared steps"), []);
  assert.deepEqual(compareView(rows, "Progress differs"), []);
  assert.deepEqual(changeSteps(combined, selected.ids), selected);
});

test("comparison CSV includes only shown public steps and positions", () => {
  const rows = compareView(compareProjects(selected, other).rows, "Other only");
  const lines = comparisonCsv(rows).split("\r\n");
  assert.equal(lines.length, 2);
  assert.equal(lines[1], '"matrix","NBA matchup matrix","","Absent","2","Open"');
});

test("reordering preserves the selected project and never wraps at either end", () => {
  const a = { name: "A", project: selected }, b = { name: "B", project: other };
  const entries = [a, b];
  assert.equal(reorderLibrary(entries, a, -1), entries);
  assert.equal(reorderLibrary(entries, b, 1), entries);
  assert.equal(reorderLibrary(entries, { ...a }, 1), entries);
  const moved = reorderLibrary(entries, b, -1);
  assert.deepEqual(moved, [b, a]);
  assert.deepEqual(readShelf(JSON.stringify(moved)), moved);
  assert.deepEqual(reorderLibrary(moved, b, 1), entries);
  assert.deepEqual(entries, [a, b]);
});

test("directional views separate reusable progress from missing tasks", () => {
  const { rows } = compareProjects(selected, other);
  const ids = (p: Parameters<typeof refineSteps>[2]) => refineSteps(rows, "", p, "Selected order").map(r => r.id);
  assert.deepEqual(ids("Ready to mark in selected"), ["profile"]);
  assert.deepEqual(ids("Ready to mark in other"), ["calendar"]);
  assert.deepEqual(ids("Open in other"), ["calendar", "workload", "matrix"]);
  assert.deepEqual(ids("Open in selected"), ["profile", "workload"]);
  assert.deepEqual(ids("Done in both"), []);
  assert.deepEqual(refineSteps(rows, "  CaLeN ", "Any progress", "Tool title").map(r => r.id), ["calendar"]);
});

test("order follows the chosen project and preserves CSV order and absent positions", () => {
  const { rows } = compareProjects(selected, other);
  const ordered = refineSteps(rows, "", "Any progress", "Other order");
  assert.deepEqual(ordered.map(r => r.id), other.ids);
  assert.deepEqual(ordered.map(displacement), [-1, null, 2, 1]);
  assert.equal(refineSteps(rows, "", "Any progress", "Largest move")[0].id, "calendar");
  assert.ok(comparisonCsv(ordered).split("\r\n")[1].startsWith('"profile"'));
  assert.deepEqual(rows.map(r => r.id), [...selected.ids, "matrix"]);
});

test("lightweight exports keep the workspace union and the public first-row contract", () => {
  const rows = [{ a: "=SUM()", b: -1 }, { c: 'a,"b' }];
  assert.equal(csv(rows).split("\r\n")[1], "\"'=SUM()\",\"-1\"");
  assert.ok(!csv(rows).includes('"c"'));
  assert.equal(workspaceCsv(rows, true).split("\r\n")[2], '"2","","","a,""b"');
});
