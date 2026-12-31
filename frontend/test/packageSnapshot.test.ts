import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { packageCaption, packageSnapshot } from "../lib/packageSnapshot.ts";
import { productionBuild, refreshPackageSnapshot } from "../scripts/package-snapshot.mjs";
import fallback from "../content/packageSnapshot.json" with { type: "json" };

const now = Date.parse("2026-12-31T00:00:00Z");
const sample = { asOf: new Date(now).toISOString(), count: 0 };
const week = 7 * 86400 * 1000;

test("a dated zero is real and invalid or expired package totals are omitted", () => {
  assert.deepEqual(packageSnapshot(fallback, Date.parse(fallback.asOf)), fallback);
  assert.deepEqual(packageSnapshot(sample, now + week - 1), sample);
  assert.equal(packageSnapshot(sample, now + week), null);
  assert.equal(packageSnapshot(sample, now - 1), null);
  assert.equal(packageCaption(sample), "0 open-source packages as of 2026-12-31 UTC");
  assert.equal(packageCaption({ ...sample, count: 1 }), "1 open-source package as of 2026-12-31 UTC");
  for (const value of [null, {}, { ...sample, asOf: "bad" }, { ...sample, name: "private" },
    ...[-1, "1", 1.2, NaN, Number.MAX_SAFE_INTEGER + 1].map(count => ({ ...sample, count }))]) {
    assert.equal(packageSnapshot(value, now), null);
  }
});

test("only production deployments refresh automatically and the shared render has no live count fallback", async () => {
  assert.equal(productionBuild({}), false);
  assert.equal(productionBuild({ VERCEL_ENV: "production" }), false);
  assert.equal(productionBuild({ VERCEL: "1", VERCEL_ENV: "preview" }), false);
  assert.equal(productionBuild({ VERCEL: "1", VERCEL_ENV: "production" }), true);
  for (const file of ["lib/tickerReads.ts", "lib/packageSnapshot.ts", "components/site/Ticker.tsx",
    "app/(site)/stats/page.tsx", "app/(site)/about/page.tsx"]) {
    const source = await readFile(new URL("../" + file, import.meta.url), "utf8");
    assert.doesNotMatch(source, /connectToDatabase|packageDirectory|packageCount\(|\/api\/packages/);
  }
});

test("the production refresh counts complete public listings and preserves the previous snapshot on failure", async t => {
  const folder = await mkdtemp(path.join(import.meta.dirname, ".package-test-"));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const target = path.join(folder, "snapshot.json");
  await writeFile(target, JSON.stringify(sample));
  const headers = { date: new Date().toUTCString(), "content-type": "application/json; charset=utf-8" };
  const one = { _id: "id-a", title: "Legacy", published: false };
  const data = (rows: unknown[]) => JSON.stringify({ success: true, message: rows });
  const good = data([one, { _id: "id-b", title: "Listed", published: true }]);
  const result = await refreshPackageSnapshot(target, async (url, options) => {
    assert.equal(url, "https://www.sportsdataverse.org/api/packages");
    assert.equal(options?.credentials, "omit");
    assert.equal(options?.redirect, "error");
    assert.ok(options?.signal);
    return new Response(good, { headers });
  });
  assert.deepEqual(result, { count: 2, asOf: new Date(headers.date).toISOString() });
  const saved = await readFile(target, "utf8");
  assert.deepEqual(JSON.parse(saved), result);

  for (const request of [
    async () => { throw new Error("interrupted"); },
    async () => new Response(good, { status: 503, headers }),
    async () => new Response(good, { status: 206, headers }),
    async () => new Response(good, { headers: { ...headers, age: "10" } }),
    async () => new Response(good, { headers: { ...headers, "content-range": "items 0-1/24" } }),
    async () => new Response(JSON.stringify({ success: true, message: [one], next: "2" }), { headers }),
    async () => new Response(good, { headers: { ...headers, date: new Date(0).toUTCString() } }),
    async () => new Response(good, { headers: { ...headers, "content-type": "text/html" } }),
    ...['{"success":false,"message":[]}', "{", data([one, one]), data([{}]),
      data([{ ...one, submittedBy: null }]), "x".repeat(2 * 1024 * 1024 + 1)]
      .map(payload => async () => new Response(payload, { headers })),
  ]) {
    await assert.rejects(refreshPackageSnapshot(target, request));
    assert.equal(await readFile(target, "utf8"), saved);
    assert.deepEqual(await readdir(folder), ["snapshot.json"]);
  }
  assert.equal((await refreshPackageSnapshot(target, async () => new Response(data([]), { headers }))).count, 0);
});
