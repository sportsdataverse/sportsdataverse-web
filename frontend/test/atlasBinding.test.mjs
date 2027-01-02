import assert from "node:assert/strict";
import { test } from "node:test";
import { MongoClient } from "mongodb";
import { atlasBinding } from "../lib/atlasBinding.ts";
import { atlasRoles } from "../scripts/atlas-roles.ts";
import { webRoles } from "../scripts/web-roles.ts";

const stages = ["development", "preview"];
const sample = (e, password = "a".repeat(44)) => ({
  VERCEL_ENV: e, VERCEL_TARGET_ENV: e, VERCEL: "1", MONGODB_INDEX_MODE: "verify",
  ["SDV_ATLAS_" + e.toUpperCase() + "_HOST"]: "sdv-web-" + e + ".example.mongodb.net",
  ["SDV_ATLAS_" + e.toUpperCase() + "_PASSWORD"]: password,
});
const shared = { MONGODB_URI: "mongodb://shared.invalid", DB_NAME: "example" };

test("reject shared, conflicting or missing bindings before driver startup", () => {
  for (const e of stages) {
    const other = stages.find(name => name !== e);
    const prefix = "SDV_ATLAS_" + e.toUpperCase();
    for (const delta of [
      shared, { DB_NAME: "" }, { MONGODB_URI: "" }, { MONGODB_INDEX_MODE: "create" },
      { MONGODB_DNS_SERVERS: "localhost" }, { VERCEL_TARGET_ENV: other },
      { VERCEL_TARGET_ENV: "production", VERCEL_ENV: "production" },
      { [prefix + "_PASSWORD"]: undefined }, { [prefix + "_PASSWORD"]: "p@ss/word" },
      { ["SDV_ATLAS_" + other.toUpperCase() + "_HOST"]: "other" },
      ...["sdv-web-" + other + ".example.mongodb.net", "other.example.mongodb.net",
        "sdv-web-" + e + ".example.mongodb.net.evil", "host/?tls=false", "host@other"].map(
        h => ({ [prefix + "_HOST"]: h })),
    ]) assert.throws(() => atlasBinding({ ...sample(e), ...delta }), { message: "Invalid isolated MongoDB binding" });
    assert.throws(() => atlasBinding({ ...shared, VERCEL_ENV: e }));
  }
  assert.throws(() => atlasBinding({ ...shared, VERCEL: "1" }));
  assert.throws(() => atlasBinding({ ...shared, VERCEL_ENV: "unknown" }));
  assert.throws(() => atlasBinding(shared));
  assert.throws(() => atlasBinding({ MONGODB_URI: "mongodb://localhost,other.example/db" }));
  assert.throws(() => atlasBinding({ ...shared, NODE_ENV: "development" }));
  assert.equal(atlasBinding({ ...shared, VERCEL_ENV: "production" }).uri, shared.MONGODB_URI);
  assert.equal(atlasBinding({ NODE_ENV: "development", MONGODB_URI: "mongodb://127.0.0.1:27017" }).isolated, false);
});

test("mocked route bundles select distinct databases and bounded TLS pools", async t => {
  const previous = process.env;
  t.after(() => { process.env = previous; });
  const connect = t.mock.method(MongoClient.prototype, "connect", async function () { return this; });
  for (const e of stages) {
    process.env = { ...sample(e), MONGODB_MAX_POOL_SIZE: "20" };
    const mod = await import("../lib/mongodb.ts?isolated=" + e);
    const { client, db } = await mod.connectToDatabase();
    assert.equal(db.databaseName, "sdv_web_" + e);
    assert.equal(client.options.maxPoolSize, 2);
    assert.equal(client.options.tls, true);
    assert.equal(client.options.credentials.username, "sdv_" + e + "_runtime");
    assert.equal(client.options.srvHost, "sdv-web-" + e + ".example.mongodb.net");
    await client.close();
  }
  assert.equal(connect.mock.callCount(), 2);
});

test("Atlas payloads grant exactly the site actions, with no wildcard, cluster or inherited role", () => {
  assert.throws(() => atlasRoles("production"));
  const grants = { FIND: "find", INSERT: "insert", UPDATE: "update", REMOVE: "remove",
    LIST_INDEXES: "listIndexes", CREATE_INDEX: "createIndex" };
  for (const e of stages) {
    const roles = atlasRoles(e);
    const db = "sdv_web_" + e;
    assert.equal(roles.length, 2);
    for (const [kind, permissions] of Object.entries(webRoles(db))) {
      const role = roles.find(r => r.roleName === "sdv_" + e + "_" + kind);
      assert.deepEqual(role.inheritedRoles, []);
      const actual = role.actions.flatMap(a => a.resources.map(resource => {
        assert.ok(resource.collection && resource.db === db && !resource.cluster);
        return [resource.collection, grants[a.action]];
      }));
      const expected = permissions.flatMap(p => p.actions.map(a => [p.resource.collection, a]));
      assert.deepEqual(actual.sort(), expected.sort());
    }
  }
});
