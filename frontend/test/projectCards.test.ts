import test from "node:test";
import assert from "node:assert/strict";
import { projectCards, projectUrl } from "../lib/projectCards.ts";

const base = { name: " Team ", description: " ", githubURL: "" };

test("examples are distinct from an empty or hidden directory", () => {
  assert.deepEqual(projectCards([]), []);
  assert.deepEqual(projectCards([{ ...base, pinned: false }, { ...base, name: " " }]), []);
  const examples = projectCards(null);
  assert.equal(examples.length, 2);
  for (const row of examples) {
    assert.match(row.previewURL!, /^https:\/\/www\.sportsdataverse\.org\/data\//);
    assert.match(row.githubURL, /^https:\/\/github\.com\/sportsdataverse\//);
  }
});

test("retain public labels and legacy IDs without owner fields", () => {
  const [row] = projectCards([{ ...base, _id: "abc", tools: [" R ", "r", "", "C++"] }]);
  assert.deepEqual(row.tools, ["R", "C++"]);
  assert.equal(row.id, "abc");
  assert.equal(row.name, "Team");
  assert.equal(row.description, "");
  assert.equal("createdBy" in row, false);
});

test("public links must be valid web addresses without credentials", () => {
  for (const raw of [23, null, "//example.org", "javascript:alert(1)", "https://", "https://user@example.org/"]) {
    assert.equal(projectUrl(raw), undefined);
  }
  assert.equal(projectUrl(" https://example.org/a b "), "https://example.org/a%20b");
});

test("cover loading requires HTTPS or local image paths", () => {
  const cover = (coverImage: string) => projectCards([{ ...base, coverImage }])[0].coverImage;
  assert.equal(cover("/images/demo.png"), "/images/demo.png");
  assert.equal(cover("https://example.org/a.png"), "https://example.org/a.png");
  for (const path of ["http://example.org", "/images/../api", "/images/%2E%2e/api", "/api"]) {
    assert.equal(cover(path), undefined);
  }
});
