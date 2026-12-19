import assert from "node:assert/strict";
import { test } from "node:test";
import { parseBody, storageFailure } from "../lib/catalogApi.ts";

test("CMS accepts object and legacy encoded bodies", () => {
  const fields = { title: "hoopR", published: false };
  assert.deepEqual(parseBody(fields), fields);
  assert.deepEqual(parseBody(JSON.stringify(fields)), fields);
});

test("malformed and non-record inputs cannot supply fields", () => {
  for (const value of [null, undefined, 0, "{", "null", "[]", ["x"]]) {
    assert.deepEqual(parseBody(value), {});
  }
});

test("a storage failure retains the error envelope without exposing driver text", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const res = storageFailure("packages", new Error("private details"));
  assert.equal(res.status, 500);
  assert.deepEqual(await res.json(), { success: false, message: "Database operation failed." });
  assert.deepEqual(log.mock.calls[0].arguments, ["Catalog operation failed", "packages", "Error"]);
});
