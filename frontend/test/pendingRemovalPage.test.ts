import { test } from "node:test";
import assert from "node:assert/strict";
import { pendingRemovalPage } from "../lib/pendingRemovalPage.ts";

test("admins can reach older removals and return to the last remaining page after retry", () => {
  assert.deepEqual(pendingRemovalPage("3", 401, 200), { page: 3, pages: 3, skip: 400 });
  assert.deepEqual(pendingRemovalPage("3", 400, 200), { page: 2, pages: 2, skip: 200 });
  assert.deepEqual(pendingRemovalPage("2", 0, 200), { page: 1, pages: 1, skip: 0 });
});

test("missing and invalid page numbers start at the first removal", () => {
  for (const page of [null, "", "-1", "0", "2.5", "NaN", "1e99"]) {
    assert.deepEqual(pendingRemovalPage(page, 205, 200), { page: 1, pages: 2, skip: 0 });
  }
});
