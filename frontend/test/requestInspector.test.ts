import { test } from "node:test";
import assert from "node:assert/strict";
import { diagnostic } from "../lib/requestInspector.ts";
import { initialQuery } from "../lib/workspaceQuery.ts";
test("copied representation includes no caller text or response secrets", () => {
  const q = {
    ...initialQuery("nba", "token"),
    column: "player",
    value: "token",
  };
  const headers = new Headers({
    "x-quota-remaining": "41",
    authorization: "Bearer token",
    "retry-after": "token",
  });
  const d = diagnostic(
    q,
    { headers, status: 200, url: "?token" } as Response,
    { data: [{ token: "token", user: { id: "token" } }] },
    2.4,
  );
  assert.equal(JSON.stringify(d).includes("token"), false);
  assert.deepEqual(d.quota, { "x-quota-remaining": "41" });
  assert.deepEqual(d.preview, [["string", "object"]]);
});
test("rate limits use numeric timing and preserve zero", () => {
  const headers = new Headers({
    "retry-after": "30",
    "x-quota-remaining": "0",
  });
  const d = diagnostic(
    initialQuery("nba", "games"),
    { headers, status: 429 },
    { message: "private" },
    11,
  );
  assert.deepEqual(d.quota, { "x-quota-remaining": "0", "retry-after": "30" });
  assert.equal(d.status, 429);
  assert.equal(d.rowCount, 0);
});
