import assert from "node:assert/strict";
import test from "node:test";
import { defaults, directoryFilters, packageIndex, packageLink, packageMatch } from "../lib/packageFilters.ts";

test("search links encode reserved characters and restore language and resource filters", () => {
  const query = { q: "hoop+R & #1", language: "R", has: "sheet" };
  const link = new URL(packageLink(directoryFilters(query)), "https://example.org");
  assert.equal(link.hash, "#directory");
  assert.deepEqual(directoryFilters(Object.fromEntries(link.searchParams)), query);
  assert.deepEqual(directoryFilters({ q: ["a","b"], language: "Pythonx", has: "constructor" }), defaults);
  assert.equal(directoryFilters({ "package-search": "x".repeat(150) }).q.length, 120);
});

test("term matching crosses fields without requiring order and intersects available resources", () => {
  const rows = [
    { title: "hoopR", sports: "Basketball", content: "Team data", sheet: "/sheet.pdf" },
    { title: "hoopR", sports: "Basketball", content: "Team data", docsHref: "https://example.org" },
  ];
  const index = packageIndex(rows);
  const match = packageMatch({ ...defaults, q: "   TEAM  basket HOOP ", has: "sheet" });
  assert.deepEqual(rows.map((row,i) => match(row, index[i])), [true,false]);
  assert.ok(!packageMatch({ ...defaults, has: "dataRepoHref" })(rows[0], index[0]));
});
