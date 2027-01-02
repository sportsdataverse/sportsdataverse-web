import assert from "node:assert/strict";
import test from "node:test";
import { Pool } from "pg";
import type { BookmarkDoc } from "../lib/platform/schemas.ts";
import { copyBatch, mappedId, prepareCopy, shadowRead, type Change } from "../scripts/bookmark-copy.ts";

const a = "fixture-" + "a".repeat(32), b = "fixture-" + "b".repeat(32);
function item(n: number, owner = a): BookmarkDoc {
  return {
    _id: n.toString(16).padStart(24, "0"), owner, name: "sample " + n,
    created_at: new Date(Date.UTC(2026, 0, 1, 0, n)).toISOString(),
    tag: "rehearsal", assets: ["sample"], sql: "select " + n,
  };
}
const snapshot = Array.from({ length: 413 }, (_, i) => item(i + 1, i === 412 ? b : a));
// Row 213 and 214 tie across the final 200-row boundary after replay.
snapshot[212].created_at = snapshot[213].created_at;
const edited = { ...snapshot[2], sql: "select 9000" };
const changes: Change[] = [
  { op: "put", row: edited, at: 1 },
  { op: "delete", row: { _id: snapshot[412]._id, owner: b }, at: 2 },
  { op: "put", row: item(414), at: 3 },
];
const final = [item(1), item(2), edited, ...snapshot.slice(3, 412), item(414)];
const visible = [item(414), ...snapshot.slice(214,412).reverse(), snapshot[212]];
const views = new Map([[a,visible], [b,[]]]);
const originalViews = new Map([[a, snapshot.slice(212,412).reverse()], [b, [snapshot[412]]]]);

test("snapshot ownership, mapped identifiers and full history survive catch-up", () => {
  const result = prepareCopy(snapshot, changes, 413);
  assert.deepEqual(result.expected, final);
  assert.equal(new Set(result.expected.map(row => mappedId(row._id))).size, 413);
  assert.equal(mappedId("aa01540300012a2aab010fff"), "00000000-aa01-5403-0001-2a2aab010fff");
});

test("hold partial, duplicate, misordered, invalid or non-fixture sources", () => {
  for (const input of [
    snapshot.slice(0, 200), [item(1), item(1)], [item(2), item(1)], [item(1, "member")],
    [{ ...item(1), created_at: "today" }], [{ ...item(1), created_at: "2026-01-01T00:00:00.000123Z" }], [{ ...item(1), sql: "" }], [{ ...item(1), extra: true }],
  ]) assert.throws(() => prepareCopy(input, [], input.length === 200 ? 413 : input.length), /Invalid bookmark trial/);
});

test("refuse journal gaps, duplicate positions, ownership changes, missing and revived deletes", () => {
  for (const events of [
    changes.slice(1), [changes[0], changes[0]], [{ op: "put", row: item(1, b), at: 1 }],
    [{ op: "delete", row: { _id: item(414)._id, owner: a }, at: 1 }],
    [...changes, { op: "put", row: item(413, b), at: 4 }],
  ] as Change[][]) assert.throws(() => prepareCopy(snapshot, events, 413), /Invalid bookmark trial/);
});

test("refuse invalid sizes, absent rosters, deployed settings and non-test mode", async () => {
  for (const limit of [0, -1, 0.5, 501]) {
    await assert.rejects(copyBatch(snapshot, [], 413, limit), /Invalid bookmark trial/);
  }
  await assert.rejects(shadowRead(snapshot, new Map([[a,visible]]), 413), /Invalid bookmark trial/);
  const env = process.env;
  try {
    process.env = { ...env, NODE_ENV: "test", VERCEL: "1" };
    await assert.rejects(copyBatch(snapshot, [], 413), /Isolated/);
    process.env = { ...env, NODE_ENV: "production" };
    await assert.rejects(copyBatch(snapshot, [], 413), /Isolated/);
  } finally {
    process.env = env;
  }
});

test("restart, catch up, compare and hold in disposable PostgreSQL",
  { skip: process.env.BOOKMARK_TRIAL_RUN !== "local" }, async () => {
    assert.deepEqual(await copyBatch(snapshot, [], 413), { applied: 100, cursor: 100, complete: false });
    assert.equal((await shadowRead(snapshot, originalViews, 413)).missing, 313);
    await assert.rejects(copyBatch([{ ...snapshot[0], tag: "drift" }, ...snapshot.slice(1)], [], 413), /failed/);
    const results = await Promise.all([copyBatch(snapshot, changes, 413), copyBatch(snapshot, changes, 413)]);
    assert.deepEqual(results.map(r => r.cursor).sort(), [200, 300]);
    assert.equal((await copyBatch(snapshot, changes, 413, 114)).cursor, 414);
    await assert.rejects(copyBatch(snapshot, [], 413), /failed/);
    const altered = [{ ...changes[0], row: item(5) }, ...changes.slice(1)] as Change[];
    await assert.rejects(copyBatch(snapshot, altered, 413), /failed/);
    assert.deepEqual(await copyBatch(snapshot, changes, 413), { applied: 2, cursor: 416, complete: true });
    assert.equal((await copyBatch(snapshot, changes, 413)).applied, 0);
    const check = await shadowRead(final, views, 413);
    assert.deepEqual(check, { sourceRows: 413, targetRows: 413, missing: 0, extra: 0,
      wrongOwner: 0, changed: 0, viewDifferences: 0, parity: true, cohortAuthorized: false });

    const tied = new Map([[a,[...visible.slice(0,199), snapshot[213]]], [b,[]]]);
    const tie = await shadowRead(final, tied, 413);
    assert.equal(tie.viewDifferences, 1);
    assert.equal(tie.parity, false);

    const db = new Pool({
      host: "127.0.0.1", port: Number(process.env.BOOKMARK_TRIAL_PORT), user: "bookmark_trial",
      password: process.env.BOOKMARK_TRIAL_OWNER, database: "sdv_bookmark_trial", ssl: false,
    });
    try {
      await db.query("UPDATE sdv_site.bookmarks SET created_at=created_at+interval '1 microsecond' WHERE id=$1",
        [mappedId(item(2)._id)]);
      assert.equal((await shadowRead(final, views, 413)).changed, 1);
      await db.query("UPDATE sdv_site.bookmarks SET created_at=$2 WHERE id=$1",
        [mappedId(item(2)._id), item(2).created_at]);
      await db.query("UPDATE sdv_site.bookmarks SET tag='bad' WHERE id=$1", [mappedId(item(1)._id)]);
      const different = await shadowRead(final, views, 413);
      assert.equal(different.changed, 1);
      assert.equal(different.viewDifferences, 0); // Too old to appear in the website list.
      assert.equal(different.parity, false);
      await db.query("UPDATE sdv_site.bookmarks SET actor=$1 WHERE id=$2", [b, mappedId(item(414)._id)]);
      const misplaced = await shadowRead(final, views, 413);
      assert.equal(misplaced.wrongOwner, 1);
      assert.equal(misplaced.viewDifferences, 2);
      assert.equal(misplaced.parity, false);

      await db.query("UPDATE sdv_site.members SET erased=true WHERE actor=$1", [b]);
      const afterErase = [...changes, { at: 4, op: "put", row: item(415) },
        { at: 5, op: "put", row: item(416,b) }] as Change[];
      await assert.rejects(copyBatch(snapshot, afterErase, 413), /failed/);
      assert.equal((await shadowRead(final, views, 413)).targetRows, 413);
      assert.equal((await copyBatch(snapshot, changes, 413)).cursor, 416);
      console.info("Bookmark rehearsal", check);
    } finally {
      await db.end();
    }
  });
