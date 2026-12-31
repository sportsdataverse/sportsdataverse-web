import { fixtureIntake } from "../lib/neon/intake.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { sitePool, siteStore } from "../lib/neon/site.ts";
import { closeStagingStore, selectedStore } from "../lib/neon/selection.ts";
import { insertBookmark, listBookmarks, deleteBookmark } from "../lib/platform/bookmarks.ts";

const actor = () => "fixture-" + randomUUID().replaceAll("-", "");
const survey = {
  role: "developer",
  languages: ["R"],
  sports: ["CFB"],
  discoveredVia: "twitter",
  updatesVia: ["github", "email"],
  newsChannel: "email",
};
const saved = { name: "synthetic", tag: "sample", assets: ["fixture"], sql: "select 1" };
test("missing or deployed configuration never connects", () => {
  const cfg = {
    NODE_ENV: "test",
    SDV_SITE_STORE: "neon-synthetic",
    SDV_NEON_SITE_PASSWORD: "unused",
    SDV_NEON_STAGE_HOST: "ep-test-pooler.us-east-1.aws.neon.tech",
  } as const;
  for (const env of [
    { ...cfg, VERCEL: "1" },
    { ...cfg, NODE_ENV: "production" as const },
    { ...cfg, SDV_NEON_SITE_PASSWORD: "" },
    { ...cfg, SDV_NEON_STAGE_HOST: "localhost" },
  ]) {
    assert.throws(() => sitePool(env), /configuration/);
  }
});
test("fixture identities only, questionnaire validation precedes writes", async () => {
  const store = siteStore({} as ReturnType<typeof sitePool>);
  await assert.rejects(store.listBookmarks("unknown"), /Synthetic/);
  assert.throws(() => store.submit(actor(), "survey", {}), /Invalid/);
  assert.throws(() => store.insertBookmark({ ...saved, sql: "" }, actor()));
});
test(
  "Neon synthetic site integration",
  { skip: process.env.SDV_SITE_STORE !== "neon-synthetic" },
  async () => {
    const store = await selectedStore();
    assert.ok(store);
    const a = actor(),
      b = actor();
    try {
      await store.submit(a, "join", {
        ...survey,
        wants_newsletter: "yes",
        wants_package: "no",
        wants_stickers: "no",
        wants_discord: "no",
      });
      process.env.SDV_NEON_FIXTURE_ACTOR = a;
      const form = (actor: string) =>
        new Request("https://example.invalid", {
          method: "POST",
          body: JSON.stringify({ email: actor + "@example.invalid", answers: survey }),
        });
      assert.equal((await fixtureIntake(form(b), "survey"))?.status, 400);
      assert.equal((await fixtureIntake(form(a), "survey"))?.status, 201);
      const [id, idB] = await Promise.all([insertBookmark(saved, a), insertBookmark(saved, b)]);
      assert.equal(await deleteBookmark(id, b), false);
      assert.deepEqual(
        (await listBookmarks(b)).map((x) => x._id),
        [idB],
      );
      assert.equal((await listBookmarks(a))[0].owner, a);
      const [erasure] = await Promise.allSettled([store.erase(a), insertBookmark(saved, a)]);
      assert.equal(erasure.status, "fulfilled");
      await assert.rejects(insertBookmark(saved, a));
      await assert.rejects(store.submit(a, "survey", survey));
      assert.deepEqual(await listBookmarks(a), []);
      await store.erase(a);
      assert.equal((await listBookmarks(b))[0]._id, idB);
      const pool = sitePool();
      try {
        assert.equal(
          (await pool.query("select has_schema_privilege('sdv_access','usage') as access")).rows[0].access,
          false,
        );
        // The second owner's bookmark exists. Missing context must see zero rows.
        assert.equal((await pool.query("select * from sdv_site.bookmarks")).rowCount, 0);
        await assert.rejects(pool.query("select answers from sdv_site.submissions"), { code: "42501" });
        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          await client.query("SELECT set_config('sdv.actor',$1,true)", [a]);
          assert.equal((await client.query("delete from sdv_site.bookmarks where id=$1", [idB])).rowCount, 0);
          await assert.rejects(
            client.query("insert into sdv_site.submissions values($1,$2,'survey','{}')", [randomUUID(), a]),
          );
        } finally {
          await client.query("ROLLBACK");
          client.release();
        }
        assert.equal(await deleteBookmark(idB, b), true);
      } finally {
        await pool.end();
      }
    } finally {
      delete process.env.SDV_NEON_FIXTURE_ACTOR;
      await Promise.all([store.erase(a), store.erase(b)]);
      await closeStagingStore();
    }
  },
);
