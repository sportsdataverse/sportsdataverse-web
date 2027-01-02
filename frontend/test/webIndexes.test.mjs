import assert from "node:assert/strict";
import test from "node:test";
import { ensureWebIndex } from "../lib/webIndexes.ts";
import { sources } from "../scripts/migration-inventory.mjs";
import { webRoles } from "../scripts/web-roles.ts";

test("runtime covers the site inventory and has no index or user management grants", () => {
  const { runtime, maintenance } = webRoles("trial");
  assert.deepEqual(runtime.map(p => p.resource.collection).sort(), [...sources].sort());
  assert.throws(() => webRoles(""));
  for (const { actions, resource } of runtime) {
    assert.ok(resource.collection && resource.db === "trial");
    assert.ok(actions.every(a => ["find", "insert", "remove", "update", "listIndexes"].includes(a)));
  }
  for (const { actions } of maintenance) assert.deepEqual(actions, ["createIndex", "listIndexes"]);
});

test("verification rejects incompatible indexes without attempting repair", async () => {
  const old = process.env.MONGODB_INDEX_MODE;
  process.env.MONGODB_INDEX_MODE = "verify";
  const check = (id, index) => ensureWebIndex({ collection: () => ({
    listIndexes: () => ({ toArray: () => [{ name: "trial", ...index }] }),
  }) }, id);
  try {
    const email = { key: { email: 1 }, unique: true, sparse: true };
    assert.equal(await check("email", email), "trial");
    for (const change of [{ unique: false }, { sparse: false }, { hidden: true },
      { partialFilterExpression: {} }, { collation: {} }, { prepareUnique: true }])
      await assert.rejects(check("email", { ...email, ...change }), /unavailable/);
    await assert.rejects(check("rate", { key: { expiresAt: 1 }, expireAfterSeconds: 60 }), /unavailable/);
    await assert.rejects(check("status", { key: { createdAt: -1, status: 1 } }), /unavailable/);
    process.env.MONGODB_INDEX_MODE = "invalid";
    await assert.rejects(check("email", email), /Invalid/);
  } finally {
    if (old === undefined) delete process.env.MONGODB_INDEX_MODE;
    else process.env.MONGODB_INDEX_MODE = old;
  }
});
