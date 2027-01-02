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
import { MongoClient } from "mongodb";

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
  const connect = (username, password) => {
    const auth = username ? { auth: { username, password }, authSource: "admin" } : {};
    const client = new MongoClient("mongodb://" + host + ":" + port, {
      ...auth, maxPoolSize: 1, directConnection: true, retryWrites: false,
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
  } finally {
    await Promise.allSettled(clients.map(c => c.close()));
    if (child.pid && child.exitCode === null && !child.signalCode) child.kill();
    await stopped;
    await rm(root, { recursive: true, force: true, maxRetries: 5 });
  }
}

test("bookmark roles isolate environments, observer, collections and DDL", {
  skip: !binary, timeout: 60000,
}, async () => {
  await withServer(async principals => {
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
