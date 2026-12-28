import assert from "node:assert/strict";
import test from "node:test";
import { simulateRead } from "../lib/apiSandbox.ts";
import { clientDownload } from "../lib/scheduleClients.ts";
import { stripTypeScriptTypes } from "node:module";

const owner = "gh:7",
  account = { owner, tier: "pro", used: 1, quota: 5, metered: true };
const file = (ext: string) => clientDownload(ext, account, owner).text();

test("clients are gated by owner and paid access and limited to one schema", async () => {
  for (const ext of ["py", "R", "ts"]) {
    for (const patch of [
      { tier: "plus" },
      { owner: "gh:9" },
      { used: 5 },
      { metered: false },
    ])
      assert.equal(
        clientDownload(ext, { ...account, ...patch }, owner).status,
        403,
      );
    const res = clientDownload(ext, account, owner);
    assert.match(res.headers.get("cache-control")!, /no-store/);
    const code = await res.text();
    assert.equal(code, await file(ext));
    assert.match(code, /mbb-demo-1/);
    assert.deepEqual(code.match(/\/v1\/[^"]+/g), ["/v1/mbb/schedule"]);
    assert.doesNotMatch(code, /https?:|gh:7|Bearer [a-z0-9]/i);
  }
  assert.equal(clientDownload("__proto__", account, owner).status, 404);
});

test("generated TypeScript pages through the sandbox, with nullable scores and bounded cursors", async () => {
  const code = stripTypeScriptTypes(await file("ts"));
  const { schedule } = await import(
    "data:text/javascript," + encodeURIComponent(code)
  );
  const rows = await schedule(
    async (path: string, q: object, h: Record<string, string>) => {
      assert.equal(path, "/v1/mbb/schedule");
      assert.equal(h.Authorization, "Bearer runtime");
      const res = simulateRead(q);
      if ("data" in res && res.data)
        Reflect.deleteProperty(res.data[0], "home_score");
      return res;
    },
    2025,
    "runtime",
  );
  assert.equal(rows.length, 6);
  assert.equal(rows[0].home_score, null);
  assert.equal(rows[5].game_id, 595);
  await assert.rejects(
    schedule(() => simulateRead({}, true), 2025),
    { status: 429, retryAfter: 30 },
  );
  const page = simulateRead({ season: 2025, limit: 3, offset: 0 });
  for (const patch of [
    { next: 0 },
    { next: 101 },
    { version: "changed" },
    { data: [{}] },
  ])
    await assert.rejects(
      schedule(() => ({ ...page, ...patch }), 2025),
      { status: 502 },
    );
});
