// Never accepts a Mongo URI. An explicit binary starts a new authenticated loopback server.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { isAbsolute, join } from "node:path";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { registerHooks } from "node:module";
import { MongoClient, ObjectId } from "mongodb";

import { webRoles, siteIndexes } from "../scripts/web-roles.ts";
import { ensureWebIndex, ensureIndexSpec } from "../lib/webIndexes.ts";
import { allowRequest } from "../lib/rateLimit.ts";
import { mongoPoolOptions } from "../lib/mongoPoolOptions.ts";

const binary = process.env.SYNTHETIC_MONGOD;
const host = "127.0.0.1";
const collection = "explore_bookmarks";
const secret = () => randomBytes(24).toString("hex");
const environments = ["primary_trial", "preview_trial", "development_trial"];
const dbName = env => "synthetic_" + env;
const denied = operation => assert.rejects(operation, { code: 13 });

async function freePort() {
  const socket = createServer();
  socket.listen(0, host);
  await once(socket, "listening");
  const { port } = socket.address();
  socket.close();
  await once(socket, "close");
  return port;
}

async function waitForServer(child, log, port) {
  // An unrelated service on a reused port must never receive a bootstrap command.
  for (let n = 0; n < 200 && child.exitCode === null && !child.signalCode; n++) {
    const rows = await readFile(log, "utf8").catch(() => "");
    const ready = rows.split("\n").some(line => {
      if (!line.includes("Waiting for connections")) return false;
      const item = JSON.parse(line);
      return item.msg === "Waiting for connections" && item.attr?.port === port;
    });
    if (ready) return;
    await delay(100);
  }
  throw new Error("Disposable MongoDB failed to start");
}

async function withServer(run) {
  assert.ok(isAbsolute(binary));
  const port = await freePort();
  const root = await mkdtemp(join(tmpdir(), "bookmark-role-"));
  const log = join(root, "server.log");
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    /^(PATH|SystemRoot|WINDIR|TEMP|TMP|LANG)$/i.test(key)));
  const child = spawn(binary, ["--auth", "--dbpath", root, "--logpath", log,
    "--bind_ip", host, "--port", String(port), "--wiredTigerCacheSizeGB", "0.25"],
  { env, windowsHide: true, stdio: "ignore" });
  const stopped = new Promise(resolve => child.once("exit", resolve).once("error", resolve));
  const clients = [];
  const connect = (username, password, options = {}) => {
    const auth = username ? { auth: { username, password }, authSource: "admin" } : {};
    const client = new MongoClient("mongodb://" + host + ":" + port, {
      ...auth, maxPoolSize: 1, ...options, directConnection: true, retryWrites: false,
      serverSelectionTimeoutMS: 4000, connectTimeoutMS: 2000,
    });
    clients.push(client);
    return client;
  };
  try {
    await waitForServer(child, log, port);
    const password = secret();
    const setup = connect();
    await setup.db("admin").command({ createUser: "bootstrap", pwd: password, roles: ["root"] });
    await setup.close();
    const bootstrap = connect("bootstrap", password);
    await run(bootstrap, connect);
  } finally {
    await Promise.allSettled(clients.map(c => c.close()));
    if (child.pid && child.exitCode === null && !child.signalCode) child.kill();
    await stopped;
    await rm(root, { recursive: true, force: true, maxRetries: 5 });
  }
}

async function withBookmarkRoles(run) {
  await withServer(async (bootstrap, connect) => {
    const principals = [];
    for (const environment of environments) {
      const db = dbName(environment);
      // A missing namespace is not a historical import. Qualify the first save separately.
      const source = bootstrap.db(db);
      assert.equal(await source.listCollections({ name: collection }).hasNext(), false);
      await source.createCollection(collection);
      for (const readOnly of [false, true]) {
        const role = environment + (readOnly ? "_observer" : "_writer");
        const actions = readOnly ? ["find"] : ["find", "insert", "remove"];
        await bootstrap.db("admin").command({ createRole: role, roles: [],
          privileges: [{ resource: { db, collection }, actions }] });
        const pwd = secret();
        await bootstrap.db("admin").command({ createUser: role, pwd, roles: [role] });
        principals.push({ db, readOnly, client: connect(role, pwd) });
      }
    }
    await bootstrap.close();
    await run(principals);
  });
}

// Resolve only the server-side Mongo connection to an authenticated
// loopback observer. The query and public mapping are the actual repository.
let source;
export const connectToDatabase = async () => ({ db: source });
export const selectedStore = async () => null;

test("the Mongo reader matches the imported 200-row page across a tie and deletion", {
  skip: !binary, timeout: 60000,
}, async () => {
  await withBookmarkRoles(async principals => {
    const db = dbName(environments[0]);
    const records = principals.find(x => x.db === db && !x.readOnly).client.db(db).collection(collection);
    source = principals.find(x => x.db === db && x.readOnly).client.db(db);
    const hooks = registerHooks({
      resolve(name, context, next) {
        if (name === "@lib/mongodb" || name === "../neon/selection.ts")
          return { shortCircuit: true, url: import.meta.url };
        return next(name, context);
      },
    });
    try {
      const { listBookmarks } = await import("../lib/platform/bookmarks.ts");
      const owner = "synthetic-owner";
      const expected = Array.from({ length: 201 }, (_, i) => (i + 1).toString(16).padStart(24, "0"));
      const docs = expected.map(id => ({
        _id: new ObjectId(id), owner, created_at: "2026-01-01T00:00:00.000Z",
        name: "Synthetic", tag: "example", assets: [], sql: "select 1",
      }));
      await records.insertMany([...docs].reverse());
      await records.insertOne({ ...docs[0], owner: "other", _id: new ObjectId("0".repeat(24)) });
      const page = async () => (await listBookmarks(owner)).map(row => row._id);
      const newer = await records.insertOne({ ...docs[0], _id: new ObjectId("f".repeat(24)),
        created_at: "2026-01-01T00:00:00.001Z" });
      assert.deepEqual(await page(), [String(newer.insertedId), ...expected.slice(0, 199)]);
      assert.equal((await records.deleteOne({ owner, _id: newer.insertedId })).deletedCount, 1);
      assert.deepEqual(await page(), expected.slice(0, 200));
      assert.equal((await records.deleteOne({ owner, _id: docs[0]._id })).deletedCount, 1);
      assert.deepEqual(await page(), expected.slice(1));
    } finally {
      hooks.deregister();
      source = undefined;
    }
  });
});

test("bookmark roles isolate environments, observer, collections and DDL", {
  skip: !binary, timeout: 60000,
}, async () => {
  await withBookmarkRoles(async principals => {
    assert.equal(principals.length, 6);
    for (const { client, db, readOnly } of principals) {
      const records = client.db(db).collection(collection);
      const query = { owner: "invented" };
      await denied(records.updateOne(query, { $set: { name: "blocked" } }));
      await denied(records.createIndex({ owner: 1 }));
      await denied(client.db(db).collection("people").findOne({}));
      await denied(client.db("admin").command({ usersInfo: 1 }));
      for (const other of environments.map(dbName).filter(x => x !== db)) {
        await denied(client.db(other).collection(collection).findOne({}));
        await denied(client.db(other).collection(collection).insertOne({ ...query }));
      }
      if (readOnly) {
        await denied(records.insertOne({ ...query }));
        await denied(records.deleteOne(query));
        assert.equal(await records.countDocuments(query), 0);
        continue;
      }
      assert.equal(await records.countDocuments(query), 0);
      const { insertedId } = await records.insertOne({ ...query, created_at: new Date().toISOString() });
      const observer = principals.find(x => x.db === db && x.readOnly);
      assert.ok(await observer.client.db(db).collection(collection).findOne({ _id: insertedId }));
      assert.equal((await records.find(query).sort({ created_at: -1 }).limit(200).toArray()).length, 1);
      assert.equal((await records.deleteOne({ _id: insertedId, owner: "other" })).deletedCount, 0);
      assert.equal((await records.deleteOne({ _id: insertedId, ...query })).deletedCount, 1);
      assert.equal(await observer.client.db(db).collection(collection).findOne({ _id: insertedId }), null);
    }
  });
});

// All three deployments use the same synthetic database and role names. Only
// the intended host can authenticate the application or maintenance password.
async function isolatedTrial(remaining, run, ready = []) {
  if (!remaining) return run(ready);
  await withServer(async (bootstrap, connect) => {
    const db = "synthetic_site";
    const roles = webRoles(db);
    for (const { resource } of roles.runtime) await bootstrap.db(db).createCollection(resource.collection);
    const credentials = {};
    for (const [role, privileges] of Object.entries(roles)) {
      const pwd = secret();
      credentials[role] = pwd;
      await bootstrap.db("admin").command({ createRole: role, privileges, roles: [] });
      await bootstrap.db("admin").command({ createUser: role, pwd, roles: [role] });
    }
    await bootstrap.close();
    const trial = { db, connect, credentials };
    return isolatedTrial(remaining - 1, run, [...ready, trial]);
  });
}

async function verifyWebRoles({ db, connect, credentials }) {
  const maintainer = connect("maintenance", credentials.maintenance);
  const runtime = connect("runtime", credentials.runtime, {
    ...mongoPoolOptions("", "2"),
    serverApi: { version: "1", strict: true, deprecationErrors: true },
  });
  let open = 0, peak = 0;
  runtime.on("connectionCreated", () => { peak = Math.max(peak, ++open); });
  runtime.on("connectionClosed", () => { open--; });
  const site = runtime.db(db);
  await assert.rejects(ensureWebIndex(site, "email"), /Required index unavailable/);
  for (const { collection, key, options } of siteIndexes) {
    const target = maintainer.db(db).collection(collection);
    await target.createIndex(key, options);
    await denied(target.findOne({}));
    await denied(target.insertOne({}));
    await denied(site.collection(collection).createIndex({ other: 1 }));
    await denied(site.collection(collection).drop());
  }
  await denied(maintainer.db(db).collection("projects").createIndex({ other: 1 }));
  await maintainer.close();
  await Promise.all(siteIndexes.map(index => ensureIndexSpec(site, index)));
  const who = { email: "synthetic@example.invalid" };
  const people = site.collection("people");
  await people.insertOne({ ...who });
  await assert.rejects(people.insertOne({ ...who }), { code: 11000 });
  assert.equal((await people.updateOne(who, { $set: { state: "review" } })).matchedCount, 1);
  assert.equal((await people.deleteOne(who)).deletedCount, 1);
  await site.collection("admin_audit").insertOne({ event: "trial" });
  await denied(site.collection("admin_audit").findOne({}));
  await denied(site.collection("admin_audit").deleteMany({}));
  await denied(site.collection("workspace_daily_updates").insertOne({}));
  await denied(site.collection("unrelated").findOne({}));
  await denied(runtime.db("other").collection("people").findOne({}));
  const time = new Date();
  const results = await Promise.all(Array.from({ length: 20 }, () =>
    allowRequest(site, "trial", { limit: 3, windowSec: 60, now: () => time })));
  assert.equal(results.filter(r => r.allowed).length, 3);
  assert.ok(peak > 0 && peak <= 2);
  await runtime.close();
  assert.equal(open, 0);
  // usersInfo is outside Stable API v1. Require an authorization denial even
  // without API strictness, using the same restricted account.
  const probe = connect("runtime", credentials.runtime);
  await denied(probe.db("admin").command({ usersInfo: 1 }));
  await probe.close();
}

test("three independent servers reject foreign credentials and separate index maintenance", {
  skip: !binary, timeout: 120000,
}, async () => {
  const old = process.env.MONGODB_INDEX_MODE;
  process.env.MONGODB_INDEX_MODE = "verify";
  try {
    await isolatedTrial(3, async trials => {
      for (const trial of trials) {
        for (const other of trials.filter(entry => entry !== trial)) {
          for (const [role, password] of Object.entries(other.credentials)) {
            const wrong = trial.connect(role, password);
            await assert.rejects(wrong.connect(), { code: 18 });
            await wrong.close();
          }
        }
        await verifyWebRoles(trial);
      }
    });
  } finally {
    if (old === undefined) delete process.env.MONGODB_INDEX_MODE;
    else process.env.MONGODB_INDEX_MODE = old;
  }
});
