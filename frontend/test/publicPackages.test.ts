import { test } from "node:test";
import assert from "node:assert/strict";
import { archiveLinks, packages } from "../lib/publicPackages.ts";

test("signed-out archive links resolve only to open repositories, licenses and season assets", () => {
  assert.deepEqual(packages.map(p => p.language), ["R", "Python", "JavaScript"]);
  for (const p of packages) {
    assert.match(p.example, /2025/);
    assert.match(p.command, /install/i);
    assert.match(p.source, /releases\/tag\/v\d+/);
    assert.match(p.terms, /LICENSE/);
  }
  assert.equal(archiveLinks.filter(url => url.endsWith(".csv")).length, 9);
  for (const url of archiveLinks) assert.match(url, /^https:\/\/(github.com\/sportsdataverse\/|creativecommons.org\/licenses\/)/);
});
