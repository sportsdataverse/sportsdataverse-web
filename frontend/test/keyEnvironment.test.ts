import { test } from "node:test";
import assert from "node:assert/strict";
import { designateKey } from "../lib/keyEnvironment.ts";
import { canDesignate, type KeysDeps } from "../lib/accountKeys.ts";

const label = { key_id: "sdv_example", environment: "testing" };
const owner = "gh:viewer",
  origin = "https://example.org";
async function run({
  body = label,
  source = origin,
  enabled = true,
  over = {},
  type = "application/json",
}: {
  body?: unknown;
  source?: string;
  enabled?: boolean;
  over?: Partial<KeysDeps>;
  type?: string;
} = {}) {
  const calls: unknown[][] = [];
  const req = new Request(origin + "/api/account/keys", {
    method: "PATCH",
    headers: { origin: source, "content-type": type },
    body: JSON.stringify(body),
  });
  const response = await designateKey(
    req,
    {
      enabled: true,
      owner: async () => owner,
      limited: async () => null,
      send: async (...call) => {
        calls.push(call);
        return Response.json(
          call[1] === "GET"
            ? { owner, tier: "pro" }
            : { ...label, token: "not returned" },
        );
      },
      ...over,
    },
    enabled,
  );
  return { calls, response };
}
test("recheck the session plan, patch exactly one designation and strip extra output", async () => {
  const { response, calls } = await run();
  assert.deepEqual(calls, [
    [owner, "GET", "/v1/me/usage"],
    [owner, "PATCH", "/v1/me/keys", label],
  ]);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { ok: true, environment: "testing" });
});
test("reject malformed input, cross-origin, missing session, disabled switch and throttling before dispatch", async () => {
  for (const [opts, status] of [
    [{ enabled: false }, 404],
    [{ over: { enabled: false } }, 404],
    [{ source: "" }, 403],
    [{ source: "https://another.org" }, 403],
    [{ type: "text/plain" }, 415],
    [{ over: { owner: async () => undefined } }, 401],
    [
      { over: { limited: async () => new Response(null, { status: 429 }) } },
      429,
    ],
    [{ body: { ...label, owner } }, 422],
    [{ body: { ...label, key_id: "../other" } }, 422],
    [{ body: { ...label, environment: "live" } }, 422],
  ] as const) {
    const { response, calls } = await run(opts);
    assert.equal(response.status, status);
    assert.deepEqual(calls, []);
  }
});
test("only the current paid owner can request an environment", async () => {
  for (const tier of ["pro", "scale", "team", "commercial"])
    assert(canDesignate({ tier, owner }, owner));
  for (const usage of [
    { owner, tier: "plus" },
    { owner, tier: "free" },
    { owner: "other", tier: "pro" },
    null,
  ]) {
    let writes = 0;
    const { response } = await run({
      over: {
        send: async (_, method) => {
          if (method !== "GET") writes++;
          return Response.json(usage);
        },
      },
    });
    assert.equal(response.status, 403);
    assert.equal(writes, 0);
  }
});
test("never accept a mismatched acknowledgement or echo upstream errors", async () => {
  for (const reply of [
    Response.json({ ...label, key_id: "other" }),
    Response.json({ ...label, environment: "development" }),
    new Response("private", { status: 404 }),
  ]) {
    const { response } = await run({
      over: {
        send: async (_, method) =>
          method === "GET" ? Response.json({ owner, tier: "scale" }) : reply,
      },
    });
    assert.equal(response.ok, false);
    assert(!(await response.text()).includes("private"));
  }
});
