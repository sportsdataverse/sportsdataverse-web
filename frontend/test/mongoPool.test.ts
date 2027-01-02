import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { MongoClient } from "mongodb";
import { mongoPoolOptions } from "../lib/mongoPoolOptions.ts";

const uri = "mongodb://127.0.0.1:27017/";
const defaults = {
  maxPoolSize: 5, minPoolSize: 0, maxConnecting: 1,
  maxIdleTimeMS: 60_000, waitQueueTimeoutMS: 5_000,
};

test("pool overrides are bounded and never accidentally select unlimited mode", () => {
  for (const invalid of [undefined, "", "0", "-1", "2.5", "21", "5e1", "12x"]) {
    assert.deepEqual(mongoPoolOptions(uri, invalid), defaults);
  }
  for (const max of [1, 8, 20]) {
    assert.equal(mongoPoolOptions(uri, String(max)).maxPoolSize, max);
  }
});

test("the driver honors tighter URI limits without allowing unbounded pools", () => {
  const strict = "mongodb://a.invalid,b.invalid/?MAXPOOLSIZE=2&maxIdleTimeMS=2500&waitQueueTimeoutMS=750";
  const loose = uri + "?maxPoolSize=0&minPoolSize=8&maxConnecting=5&waitQueueTimeoutMS=0&maxIdleTimeMS=90000";
  for (const [url, expected] of [
    [strict, { ...defaults, maxPoolSize: 2, maxIdleTimeMS: 2500, waitQueueTimeoutMS: 750 }],
    [loose, defaults],
  ] as const) {
    const client = new MongoClient(url, mongoPoolOptions(url));
    for (const key of Object.keys(defaults) as (keyof typeof defaults)[]) {
      assert.equal(client.options[key], expected[key]);
    }
  }
});

// Evaluate distinct module instances as separate route bundles would. No
// connection is allowed to leave the process, even on the retry path.
let bundle = 0;
function mockConnections(t: TestContext) {
  const previous = process.env;
  process.env = { ...previous, MONGODB_URI: uri, DB_NAME: "offline" + bundle, MONGODB_MAX_POOL_SIZE: "3" };
  for (const name of Object.keys(process.env)) {
    if (name.startsWith("SDV_ATLAS_") || name.startsWith("VERCEL") || name === "MONGODB_DNS_SERVERS")
      delete process.env[name];
  }
  t.after(() => { process.env = previous; });
  const connect = t.mock.method(MongoClient.prototype, "connect", async function (this: MongoClient) { return this; });
  const close = t.mock.method(MongoClient.prototype, "close", async () => {});
  return { connect, close };
}

function load(): Promise<typeof import("../lib/mongodb.ts")> {
  return import("../lib/mongodb.ts?bundle=" + ++bundle);
}

test("concurrent callers and later requests share a client across route bundles", async t => {
  const { connect, close } = mockConnections(t);
  const a = await load();
  const b = await load();
  const batch = Array.from({ length: 50 }, (_, i) => (i % 2 ? a : b).connectToDatabase());
  const results = await Promise.all(batch);
  const { client } = await a.connectToDatabase();
  assert.ok(results.every(result => result.client === client));
  assert.equal(client.options.maxPoolSize, 3);
  assert.equal(connect.mock.callCount(), 1);
  assert.equal(close.mock.callCount(), 0);
});

test("a different database, URI or effective cap cannot reuse the previous connection", async t => {
  mockConnections(t);
  const original = await (await load()).connectToDatabase();
  const db = process.env.DB_NAME;
  process.env.DB_NAME = "other";
  const other = await (await load()).connectToDatabase();
  assert.equal(other.db.databaseName, "other");
  process.env.DB_NAME = db;
  process.env.MONGODB_URI = "mongodb://127.0.0.1:27018/";
  const host = await (await load()).connectToDatabase();
  process.env.MONGODB_URI = uri;
  process.env.MONGODB_MAX_POOL_SIZE = "2";
  const smaller = await (await load()).connectToDatabase();
  assert.equal(smaller.client.options.maxPoolSize, 2);
  assert.equal(new Set([original.client, other.client, host.client, smaller.client]).size, 4);
});

test("a failed shared attempt closes once, preserves its error and permits a fresh retry", async t => {
  const { connect, close } = mockConnections(t);
  const failure = new Error("connect failed");
  t.mock.method(console, "error", () => {});
  connect.mock.mockImplementationOnce(async () => { throw failure; });
  close.mock.mockImplementationOnce(async () => { throw new Error("close failed"); });
  const a = await load();
  const b = await load();
  const attempts = [a.connectToDatabase(), b.connectToDatabase()];
  await Promise.all(attempts.map(promise => assert.rejects(promise, e => e === failure)));
  assert.equal(close.mock.callCount(), 1);
  assert.equal(connect.mock.callCount(), 1);
  const retry = await b.connectToDatabase();
  assert.equal(retry.client, (await a.connectToDatabase()).client);
  assert.equal(connect.mock.callCount(), 2);
});

test("failure after connect also releases the client before the next attempt", async t => {
  const { connect, close } = mockConnections(t);
  process.env.DB_NAME = "invalid.database";
  const bundle = await load();
  await assert.rejects(bundle.connectToDatabase(), /database name/i);
  assert.equal(connect.mock.callCount(), 1);
  assert.equal(close.mock.callCount(), 1);
});

test("a stalled connection and cleanup keep subsequent bursts on one attempt", async t => {
  const { connect, close } = mockConnections(t);
  t.mock.method(console, "error", () => {});
  t.mock.method(console, "warn", () => {});
  const stalled = Promise.withResolvers<void>();
  const cleanup = Promise.withResolvers<void>();
  const closing = Promise.withResolvers<void>();
  connect.mock.mockImplementationOnce(async function (this: MongoClient) {
    await stalled.promise;
    return this;
  });
  close.mock.mockImplementationOnce(async () => {
    closing.resolve();
    await cleanup.promise;
  });
  const first = await load();
  const request = first.connectToDatabase();
  const second = await load();
  const burst = () => Array.from({ length: 30 }, () => second.connectToDatabase());
  assert.ok(burst().every(p => p === request));
  stalled.reject(new Error("synthetic failure"));
  await closing.promise;
  assert.ok(burst().every(p => p === request));
  assert.equal(connect.mock.callCount(), 1);
  cleanup.resolve();
  await assert.rejects(request, /synthetic failure/);
  await Promise.all(burst());
  assert.equal(connect.mock.callCount(), 2);
  assert.equal(close.mock.callCount(), 1);
});
