import assert from "node:assert/strict";
import test from "node:test";
import type { Db } from "mongodb";
import { loadPublicProjects, projectProjection } from "../lib/projectDirectory.ts";

test("public page and API share a bounded, projected read including legacy projects", async () => {
  let queries = 0;
  const seen: unknown[] = [];
  const db = { collection(name: string) {
    seen.push(name);
    return { find(filter: unknown, options: { projection: object; maxTimeMS: number }) {
      queries++;
      seen.push(filter, options.projection, options.maxTimeMS);
      return { sort(order: unknown) {
        seen.push(order);
        return { toArray: async () => [{ name:"Legacy", _id:{ toJSON: () => "abc" }, createdAt: new Date(0) }] };
      } };
    } };
  } } as unknown as Db;
  const connect = async () => ({ db });
  const batch = await Promise.all(Array.from({ length: 20 }, () => loadPublicProjects(connect)));
  assert.equal(queries, 1);
  assert.deepEqual(seen, ["projects", { pinned: { $ne: false } }, projectProjection, seen[3], { createdAt: -1, _id: -1 }]);
  assert.ok(Number(seen[3]) > 0 && Number(seen[3]) <= 8000);
  assert.equal("createdBy" in projectProjection, false);
  assert.equal("updatedBy" in projectProjection, false);
  assert.deepEqual(batch[19], [{ name:"Legacy", _id:"abc", createdAt:"1970-01-01T00:00:00.000Z" }]);
  await loadPublicProjects(connect);
  assert.equal(queries, 2);
});

test("timeouts log only the operation and bounded timing", async t => {
  const warning = t.mock.method(console,"warn",()=>{});
  const db = { collection() { throw Object.assign(new Error("secret"), { code:50 }); } } as unknown as Db;
  assert.equal(await loadPublicProjects(async () => ({ db })), null);
  const line = warning.mock.calls[0].arguments[0];
  assert.doesNotMatch(line, /secret/);
  assert.equal(JSON.parse(line).operation, "projects.list");
  assert.equal(JSON.parse(line).outcome, "timeout");
});
