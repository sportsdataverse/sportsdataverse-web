import test from "node:test";
import assert from "node:assert/strict";
import type { Db } from "mongodb";
import { catalogRead } from "../lib/catalogRead.ts";
import { packageCount, loadPackages } from "../lib/packageDirectory.ts";
import { PUBLIC_PACKAGE_FILTER, PUBLIC_PACKAGE_PROJECTION } from "../lib/packageVisibility.ts";

test("sixty simultaneous readers issue one query per public package shape", async () => {
  const seen: unknown[] = [];
  const db = { collection: () => ({
    countDocuments: async (filter: unknown) => { seen.push(filter); return 0; },
    find: (filter: unknown, options: { projection: object }) => ({
      sort: (sort: unknown) => ({ toArray: async () => {
        seen.push({filter, projection: options.projection, sort});
        return [];
      } }),
    }),
  }) } as unknown as Db;
  const connect = async () => ({ db });
  const results = await Promise.all(Array.from({ length: 20 }, () =>
    Promise.all([packageCount(connect), loadPackages(connect, "directory"), loadPackages(connect, "api")])));
  assert.deepEqual(results[19], [0, [], []]);
  assert.deepEqual(seen, [PUBLIC_PACKAGE_FILTER, ...[{ title: 1 }, { published: -1 }].map(sort =>
    ({filter: PUBLIC_PACKAGE_FILTER, projection: PUBLIC_PACKAGE_PROJECTION, sort}))]);
});

test("queries in progress are closed to new readers, even before the first result", async () => {
  const started = Promise.withResolvers<void>(), first = Promise.withResolvers<number>();
  let calls = 0;
  const publicCount = catalogRead("packages.count", async () => {
    if (++calls > 1) return 0;
    started.resolve();
    return first.promise;
  });
  const connect = async () => ({ db: {} as Db });
  const old = publicCount(connect, 1000);
  await started.promise;
  assert.equal(await publicCount(connect, 1000), 0);
  first.resolve(1);
  assert.equal(await old, 1);
});

test("budget and connector boundaries are isolated and failures clear the group", async t => {
  t.mock.method(console,"error",()=>{});
  let calls = 0;
  const connect = async () => { if (++calls === 1) throw Error(); return { db:{} as Db }; };
  const read = catalogRead("packages.count", async () => 1);
  assert.deepEqual(await Promise.all([read(connect,500), read(connect,500),
    read(connect,1000), read(() => connect(),500)]), [null,null,1,1]);
  assert.equal(await read(connect,500),1);
  assert.equal(calls,4);
});
