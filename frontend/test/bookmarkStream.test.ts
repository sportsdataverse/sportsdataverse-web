import assert from "node:assert/strict";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { siteStore } from "../lib/neon/site.ts";
import { localPool, mappedId } from "../scripts/bookmark-copy.ts";
import { advance, beginSnapshot, handoff, originalId, writeBatch } from "../scripts/bookmark-stream.ts";
import { shadowObserver } from "../scripts/bookmark-shadow.ts";

const [a, b, c] = ["a","b","c"].map(tag => ({
  legacy: "source-" + tag.repeat(24), actor: "fixture-" + tag.repeat(32), approved: true, erased: false,
}));
const id = (n: number) => n.toString(16).padStart(24, "0");
function put(n: number, binding = a) {
  return { op: "put" as const, row: {
    _id: id(n), owner: binding.legacy, name: "Synthetic " + n, sql: "opaque " + n,
    tag: "trial", assets: ["sample"], created_at: new Date(Date.UTC(2026,1,1,0,n)).toISOString(),
  } };
}
async function drain(observer: ReturnType<typeof shadowObserver>) {
  for (let i=0; i<500 && observer.counts().active; i++) await delay(2);
  assert.equal(observer.counts().active, 0);
}

test("only the mapped namespace can produce a legacy link", () => {
  assert.equal(originalId(mappedId(id(30))), id(30));
  assert.throws(() => originalId("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"));
  assert.throws(() => originalId(id(0)));
});

test("shadow roster rejects ambiguous mappings, revocation and observed changes", async () => {
  const read = async () => [{ ...put(1).row, owner:a.actor, _id:mappedId(id(1)) }];
  assert.throws(() => shadowObserver([a,{...a, legacy:b.legacy}],read));
  assert.throws(() => shadowObserver([a,{...a, actor:b.actor}],read));
  const observer = shadowObserver([a,{...b,approved:false},{...c,erased:true}],read,1000);
  observer.observe(b.legacy, []);
  observer.observe(c.legacy, []);
  observer.observe(a.legacy,[put(1).row]);
  observer.observe(a.legacy,[put(2).row]);
  await drain(observer);
  observer.observe(a.legacy,[]);
  observer.revoke(a.legacy);
  await drain(observer);
  assert.deepEqual(observer.counts(), { skipped:3, busy:0, matches:1, differences:1,
    failures:0, late:0, active:0, trafficAuthorized:false });
});

test("withdrawal cancels all reads for one owner and holds their slots until settlement", async () => {
  const seen: [string, AbortSignal][] = [];
  let release!: () => void;
  const wait = new Promise<void>(resolve => { release = resolve; });
  const observer = shadowObserver([a,b], async (actor, signal) => {
    seen.push([actor, signal]);
    await wait;
    if (signal.aborted && signal === seen[0][1]) throw new Error("cancelled");
    return [];
  }, 1000, 3);
  for (const row of [a,b,a]) observer.observe(row.legacy, []);
  await new Promise<void>(resolve => setImmediate(resolve));
  observer.revoke(a.legacy);
  observer.revoke(a.legacy);
  observer.observe(b.legacy, []);
  observer.observe(a.legacy, []);
  release();
  await drain(observer);
  assert.deepEqual(seen.map(([actor, signal]) => [actor, signal.aborted]),
    [[a.actor,true],[b.actor,false],[a.actor,true]]);
  assert.deepEqual(observer.counts(), { skipped:3, busy:1, matches:1, differences:0,
    failures:0, late:0, active:0, trafficAuthorized:false });
});

test("failed, busy and late shadow calls never return private input", async () => {
  let release!: () => void;
  const wait = new Promise<void>(resolve => { release = resolve; });
  const stalled = shadowObserver([a], async () => { await wait; return []; },20,1);
  assert.equal(stalled.observe(a.legacy,[]),undefined);
  stalled.observe(a.legacy,[]);
  await delay(40);
  release();
  await drain(stalled);
  assert.equal(stalled.counts().late,1);
  assert.equal(stalled.counts().busy,1);
  const failed = shadowObserver([a],async () => { throw new Error("private"); },1000);
  failed.observe(a.legacy,[]);
  failed.observe(a.legacy,[put(1,b).row]);
  await drain(failed);
  assert.equal(failed.counts().failures,2);
  assert.ok(!JSON.stringify(failed.counts()).includes("private"));
});

test("copy, catch up, fence, reverse and verify a synthetic writer",
  {skip:process.env.BOOKMARK_TRIAL_RUN !== "local"}, async () => {
    const db = localPool("bookmark_trial"), viewer = localPool("sdv_site_client");
    const store = siteStore(viewer);
    try {
      for (const binding of [a,b,c]) {
        await db.query("INSERT INTO trial.owners VALUES ($1,$2,true)",[binding.legacy,binding.actor]);
      }
      await assert.rejects(db.query("INSERT INTO trial.owners VALUES ($1,$2,true)",["source-"+id(4),a.actor]));
      await assert.rejects(db.query("INSERT INTO trial.owners VALUES ($1,$2,false)",["source-"+id(5),"fixture-"+"d".repeat(32)]));
      await assert.rejects(writeBatch("seed",[put(1,{...a,legacy:"source-"+id(5)})]));
      const rows = Array.from({length:450},(_,i)=>put(i+1, i<400?a:b));
      rows[199].row.created_at = rows[200].row.created_at;
      for (let i=0;i<rows.length;i+=90) await writeBatch("seed",rows.slice(i,i+90));
      await assert.rejects(writeBatch("seed",[put(1)]));
      await assert.rejects(beginSnapshot(449));
      await beginSnapshot(450);
      await assert.rejects(advance(101));
      await assert.rejects(writeBatch("seed",[put(600)]));
      await advance(50);
      const progress = await Promise.all([advance(50),advance(50)]);
      assert.deepEqual(progress.map(x=>x.copied).sort((x,y)=>x-y),[100,150]);
      const edit = put(1);
      edit.row.name = "Changed";
      await writeBatch("copy",[edit,{op:"expire",row:{owner:a.legacy,_id:id(2)}},
        {op:"erase",row:{owner:b.legacy}},put(451,c)]);
      await assert.rejects(writeBatch("copy",[put(2)]));
      await assert.rejects(writeBatch("copy",[put(401,c)]));
      await assert.rejects(writeBatch("copy",[put(452,b)]));
      await assert.rejects(handoff("target"));
      for (let i=0;i<6;i++) await advance(50);
      await db.query("UPDATE trial.events SET seq=9 WHERE seq=1");
      await assert.rejects(advance());
      await db.query("UPDATE trial.events SET seq=1 WHERE seq=9");
      assert.equal((await advance(2)).pending,2);
      assert.equal((await advance(2)).pending,0);
      assert.equal((await advance()).pending,0);
      const sample = mappedId(id(1));
      await db.query("UPDATE sdv_site.bookmarks SET created_at=created_at+interval '1 microsecond' WHERE id=$1",[sample]);
      await assert.rejects(handoff("target"));
      await db.query("UPDATE sdv_site.bookmarks SET created_at=created_at-interval '1 microsecond' WHERE id=$1",[sample]);
      assert.deepEqual(await handoff("target"),{rehearsal:"target",trafficAuthorized:false});
      await assert.rejects(writeBatch("copy",[put(455)]));
      assert.deepEqual(await store.listBookmarks(b.actor),[]);
      const legacy = (await db.query("SELECT doc FROM trial.legacy WHERE owner=$1 ORDER BY doc->>'created_at' DESC,id LIMIT 200",[a.legacy])).rows.map(r=>r.doc);
      assert.equal(legacy.at(-1)._id,id(200));
      const timing:number[] = [];
      const observer = shadowObserver([a],async actor=>{
        const t = performance.now(), result = await store.listBookmarks(actor);
        timing.push(performance.now()-t);
        return result;
      },1000);
      for (let i=0;i<50;i++) {
        observer.observe(a.legacy,legacy);
        await drain(observer);
      }
      assert.equal(observer.counts().matches,50);
      const changed = legacy.slice();
      changed[199] = rows[200].row;
      observer.observe(a.legacy,changed);
      await drain(observer);
      assert.equal(observer.counts().differences,1);
      timing.sort((x,y)=>x-y);
      console.info("Local 200-row reads",timing.length,"median ms",timing[25],"p95 ms",timing[48]);
      const link = mappedId(id(451));
      assert.equal((await store.listBookmarks(c.actor))[0]._id,link);
      await assert.rejects(writeBatch("target",[{op:"delete",row:{owner:a.legacy,_id:originalId(link)}}]));
      await assert.rejects(writeBatch("target",[put(460,b)]));
      await writeBatch("target",[{op:"delete",row:{owner:c.legacy,_id:originalId(link)}},
        {op:"erase",row:{owner:a.legacy}},put(452,c)]);
      await handoff("frozen");
      await assert.rejects(handoff("returned"));
      await assert.rejects(writeBatch("frozen" as "copy",[put(453,c)]));
      await assert.rejects(writeBatch("target",[put(453,c)]));
      await assert.rejects(writeBatch("returned",[put(453,c)]));
      await advance(2);
      await assert.rejects(handoff("returned"));
      await advance(1);
      await assert.rejects(handoff("seed" as "returned"));
      await handoff("returned");
      await assert.rejects(writeBatch("returned",[put(453,a)]));
      await assert.rejects(writeBatch("returned",[put(451,c)]));
      await writeBatch("returned",[put(453,c)]);
      assert.deepEqual((await db.query("SELECT id FROM trial.legacy ORDER BY id")).rows.map(r=>r.id),[id(452),id(453)]);
      assert.equal((await db.query("SELECT FROM trial.events UNION ALL SELECT FROM trial.snapshot")).rowCount,0);
    } finally {
      await Promise.all([db.end(),viewer.end()]);
    }
  });
