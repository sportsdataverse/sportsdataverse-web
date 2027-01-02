import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { packageSnapshot } from "../lib/packageSnapshot.ts";
import { refreshPackageSnapshot } from "../scripts/package-snapshot.mjs";

test("denied or stale refreshes release the response and preserve the dated aggregate", async t => {
  const folder = await mkdtemp(join(tmpdir(), "sdv-aggregate-"));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const target = join(folder, "snapshot.json");
  const now = Date.now();
  const saved = { count: 7, asOf: new Date(now - 3600_000).toISOString() };
  await writeFile(target, JSON.stringify(saved));
  const date = new Date(now).toUTCString();
  const cases = [
    ...[401, 403, 429, 503].map(status => ({ status, date, age: "0" })),
    { status: 200, date, age: "0e0" },
    { status: 200, date, age: "30" },
    { status: 200, date: new Date(now - 120_000).toUTCString(), age: "0" },
  ];
  for (const { status, age, date } of cases) {
    let cancelled = false;
    let pulled = false;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) { pulled = true; controller.close(); },
      cancel() { cancelled = true; },
    }, { highWaterMark: 0 });
    const headers = { age, date, "content-type": "application/json" };
    await assert.rejects(refreshPackageSnapshot(target, async () => new Response(body, { status, headers })),
      /Unavailable public directory/);
    assert.equal(cancelled, true);
    assert.equal(pulled, false);
    const fallback = JSON.parse(await readFile(target, "utf8"));
    assert.deepEqual(packageSnapshot(fallback, now), saved);
    assert.equal(packageSnapshot(fallback, now + 7 * 86400_000), null);
  }
  assert.deepEqual(await readdir(folder), ["snapshot.json"]);
});
