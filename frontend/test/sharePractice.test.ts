import assert from "node:assert/strict";
import test from "node:test";
import { access, reports } from "../lib/sharePractice.ts";

test("links never grant a seat or cross a club boundary", () => {
  for (const person of ["Jo", "Bo"] as const) {
    for (const r of reports) {
      const rights = access(person, r, "view");
      assert.deepEqual([rights.read, rights.download, rights.edit, rights.delete, rights.transfer], Array(5).fill(false));
      assert.equal(rights.hidden.length, 3);
    }
  }
});

test("expiry removes only the grant from the link", () => {
  assert.equal(access("Max", reports[1], "view").read, true);
  assert.equal(access("Max", reports[1], "expired").read, false);
  assert.equal(access("Max", reports[0], "expired").read, true);
  assert.equal(access("Max", reports[0], "view").download, false);
  const editor = access("Lin", reports[0], "none");
  assert.ok(editor.edit && editor.download && !editor.transfer && !editor.delete);
  assert.deepEqual(access("Lin", reports[1], "view").hidden, ["Shot coordinates", "Owner notes"]);
});
