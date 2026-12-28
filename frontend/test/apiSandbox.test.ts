import { test } from "node:test";
import assert from "node:assert/strict";
import { simulateRead } from "../lib/apiSandbox.ts";
const q = { season: 2025, limit: 3, offset: 0 };
test("two pages repeat without transport or quota", (t) => {
  const fetch = t.mock.method(globalThis, "fetch", () => {
    throw Error();
  });
  const ids = () =>
    [0, 3].flatMap((offset) => {
      const result = simulateRead({ ...q, offset });
      return "data" in result ? (result.data ?? []).map((g) => g.game_id) : [];
    });
  assert.deepEqual(ids(), [600, 599, 598, 597, 596, 595]);
  assert.deepEqual(ids(), ids());
  assert.equal(fetch.mock.callCount(), 0);
});
test("empty and denied requests never echo credentials", () => {
  assert.deepEqual(simulateRead({ ...q, offset: 6 }), {
    version: "mbb-demo-1",
    status: 200,
    data: [],
    next: null,
  });
  assert.equal(simulateRead({ ...q, limit: 0 }).status, 400);
  assert.equal(
    JSON.stringify(simulateRead({ ...q, token: "secret" })).includes("secret"),
    false,
  );
  assert.deepEqual(simulateRead(q, true), {
    status: 429,
    retryAfter: 30,
    version: "mbb-demo-1",
    message: "Simulated rate limit.",
  });
});
