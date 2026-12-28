import { test } from "node:test";
import assert from "node:assert/strict";
import { loadAccount, type KeysDeps } from "../lib/accountKeys.ts";
import { budgetFor, setBudget } from "../lib/keyBudget.ts";

const owner = "gh:42";
const origin = "https://example.org";
const usage = { owner, metered: true, tier: "pro", quota: 100 };
const budget = { ceiling: 50, used: 20, remaining: 30, account_remaining: 70 };
const key_id = "sdv_example";

async function run({
  body = { key_id, ceiling: 50 }, data = budget, account = usage, source = origin, enabled = true, over = {},
}: { body?: unknown; data?: unknown; account?: unknown; source?: string; enabled?: boolean; over?: Partial<KeysDeps> } = {}) {
  const calls: unknown[][] = [];
  const request = new Request(origin + "/api/account/keys", {
    method: "PUT", body: JSON.stringify(body), headers: { "Content-Type": "application/json", origin: source },
  });
  const response = await setBudget(request, {
    enabled: true, owner: async () => owner, limited: async () => null,
    send: async (...args) => {
      calls.push(args);
      return Response.json(args[1] === "GET" ? account : { budget: data, secret: "private" });
    }, ...over,
  }, enabled);
  return { response, calls };
}

test("load an owner-matched budget and enforce the lower available balance", async () => {
  for (const id of [owner, "other"]) {
    const state = await loadAccount(async (_, path) => Response.json(path.endsWith("usage") ? usage : { keys: [], owner: id, budget }));
    assert.equal("budget" in state, id === owner);
  }
  const capped = { ...budget, account_remaining: 8, remaining: 8 };
  assert.deepEqual(budgetFor(usage, owner, capped), { ...capped, quota: 100 });
  assert.equal(budgetFor(usage, owner, { ...capped, remaining: 30 }), null);
  assert.equal(budgetFor(usage, "other", budget), null);
});
test("paid owners can set, pause, increase or remove the ceiling without resetting usage", async () => {
  for (const [ceiling, remaining] of [[50, 30], [0, 0], [100, 70], [null, 70]] as const) {
    const body = { key_id, ceiling };
    const data = { ...budget, ceiling, remaining };
    const { calls, response } = await run({ body, data: { ...data, token: "private" } });
    assert.deepEqual(calls, [[owner, "GET", "/v1/me/usage"], [owner, "PUT", "/v1/me/keys", body]]);
    assert.deepEqual(await response.json(), { ok: true, budget: { ...data, quota: 100 } });
    assert.match(response.headers.get("cache-control")!, /no-store/);
  }
});
test("refuse cross-owner, tier, quota, input, origin, session, throttling and flag failures before writing", async () => {
  for (const [options, status] of [
    [{ enabled: false }, 404], [{ over: { enabled: false } }, 404],
    [{ source: "https://other.org" }, 403], [{ over: { owner: async () => undefined } }, 401],
    [{ over: { limited: async () => new Response(null, { status: 429 }) } }, 429],
    [{ body: { owner, key_id, ceiling: 5 } }, 422], [{ body: { key_id, ceiling: 5.5 } }, 422],
    [{ body: { key_id, ceiling: -1 } }, 422], [{ body: { key_id, ceiling: 101 } }, 422],
    [{ body: { key_id, ceiling: "0" } }, 422], [{ body: { key_id: "../key", ceiling: 0 } }, 422],
    [{ account: { ...usage, owner: "other" } }, 403], [{ account: { ...usage, tier: "plus" } }, 403],
    [{ account: { ...usage, metered: false } }, 403],
  ] as const) {
    const { calls, response } = await run(options);
    assert.equal(response.status, status);
    assert.equal(calls.some(([, method]) => method === "PUT"), false);
  }
});
test("reject stale, inconsistent and missing acknowledgements", async () => {
  for (const data of [null, { ...budget, ceiling: null, remaining: 70 }, { ...budget, used: -1 }, { ...budget, remaining: 31 }]) {
    const { response } = await run({ data });
    assert.equal(response.status, 503);
    assert.ok(!(await response.text()).includes("private"));
  }
});
