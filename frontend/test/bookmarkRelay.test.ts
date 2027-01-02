import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { siteStore } from "../lib/neon/site.ts";
import { localPool, mappedId } from "../scripts/bookmark-copy.ts";
import { locked, writeBatch } from "../scripts/bookmark-stream.ts";
import { initializeRelay, relayPage, sealRelay } from "../scripts/bookmark-relay.ts";

const [a,b,c] = ["a","b","c"].map(k => ({ owner:"source-"+k.repeat(24), actor:"fixture-"+k.repeat(32) }));
const id = (n: number) => n.toString(16).padStart(24,"0");
function save(n: number, {owner} = a) {
  return { op:"put" as const, row:{
    _id:id(n), name:"Trial "+n, owner, sql:"opaque "+n, tag:"trial", assets:["fixture"],
    created_at:new Date(Date.UTC(2026,1,1,0,n)).toISOString(),
  } };
}

test("a relay cannot reuse the same local port", () => {
  const key = "BOOKMARK_TRIAL_PEER_PORT", before = process.env[key];
  try {
    process.env[key] = process.env.BOOKMARK_TRIAL_PORT ?? "0";
    assert.throws(() => localPool("bookmark_trial", true));
  } finally {
    if (before === undefined) delete process.env[key];
    else process.env[key] = before;
  }
});

async function start() {
  const run = randomBytes(16).toString("hex");
  for (const peer of [false,true]) {
    await initializeRelay(peer, run);
    await locked(async db => {
      for (const row of [a,b,c]) {
        await db.query("INSERT INTO sdv_site.members(actor) VALUES ($1)", [row.actor]);
        await db.query("INSERT INTO sdv_site.bookmark_owners VALUES ($1,$2,$3,true)",
          [row.actor.replace("fixture-", "subject-"),row.owner,row.actor]);
        await db.query("INSERT INTO trial.owners VALUES ($1,$2,true)", [row.owner,row.actor]);
      }
    },peer);
  }
  await assert.rejects(relayPage(false,true));
  await assert.rejects(writeBatch("target",[save(1)],true));
  for (let start=1; start<=201; start+=50) {
    await writeBatch("copy",Array.from({length:50},(_,i)=>save(start+i, start+i>201 ? b : a)));
  }
  await writeBatch("copy",[{ op:"erase", row:{owner:b.owner} },save(251,c)]);
  assert.equal(await sealRelay(false),252);
  await assert.rejects(writeBatch("copy",[save(300)]));
  await assert.rejects(relayPage(false,true));
  assert.equal((await relayPage(false)).pending,202);
}

async function forward() {
  // Even a syntactically valid journal from another run is ineligible.
  const expected = await locked(async db => {
    const binding = await db.query("SELECT run FROM trial.relay");
    await db.query("UPDATE trial.relay SET run=translate(run, '0123456789abcdef', '123456789abcdef0')");
    return binding.rows[0].run;
  },true);
  await assert.rejects(relayPage(false));
  await locked(async db => { await db.query("UPDATE trial.relay SET run=$1",[expected]); },true);
  // A missing position in the middle must roll back the entire received page.
  await locked(async db => { await db.query("UPDATE trial.events SET seq=300 WHERE seq=75"); });
  await assert.rejects(relayPage(false));
  await locked(async db => { await db.query("UPDATE trial.events SET seq=75 WHERE seq=300"); });
  assert.equal((await locked(async db=>db.query("SELECT FROM sdv_site.bookmarks"),true)).rowCount,50);
  const results = await Promise.all([relayPage(false),relayPage(false)]);
  assert.deepEqual(results.map(r=>r.pending).sort((x,y)=>x-y),[102,152]);
  for (const pending of [52,2,0]) assert.equal((await relayPage(false)).pending,pending);

  async function adjust(sign:"+"|"-") {
    await locked(async db => { await db.query(
      "UPDATE sdv_site.bookmarks SET created_at=created_at"+sign+"interval '1 microsecond' WHERE id=$1",[mappedId(id(1))]);
    },true);
  }
  await adjust("+");
  await assert.rejects(relayPage(false,true));
  await adjust("-");
  assert.deepEqual(await relayPage(false,true),{pending:0,trafficAuthorized:false});
  await assert.rejects(relayPage(false,true));
  await assert.rejects(writeBatch("copy",[save(300)]));
  const viewer = localPool("sdv_site_client",true);
  try {
    const store = siteStore(viewer);
    const visible = await store.listBookmarks(a.actor);
    assert.deepEqual(visible.map(r=>r._id),Array.from({length:200},(_,i)=>mappedId(id(201-i))));
    assert.deepEqual(await store.listBookmarks(b.actor),[]);
    assert.equal((await store.listBookmarks(c.actor))[0]._id,mappedId(id(251)));
  } finally {
    await viewer.end();
  }
}

async function reverse() {
  await assert.rejects(writeBatch("target",[save(253,b)],true));
  await assert.rejects(writeBatch("target",[save(204,c)],true));
  await assert.rejects(writeBatch("target",[{op:"delete",row:{owner:c.owner,_id:id(1)}}],true));
  await writeBatch("target",[
    {op:"delete",row:{owner:c.owner,_id:id(251)}},
    {op:"erase",row:{owner:a.owner}},
    save(252,c),
  ],true);
  await assert.rejects(relayPage(true,true));
  assert.equal(await sealRelay(true),255);
  await assert.rejects(writeBatch("target",[save(253,c)],true));
  await assert.rejects(writeBatch("returned",[save(253,c)]));
  await assert.rejects(relayPage(false,true));
  await assert.rejects(relayPage(true,true));
  assert.equal((await relayPage(true)).pending,0);
}

async function checkCustody() {
  for (const peer of [false,true]) {
    const prefix = peer ? "BOOKMARK_TRIAL_PEER_" : "BOOKMARK_TRIAL_";
    assert.equal(process.env[prefix+"OWNER"],undefined);
    assert.equal(process.env[prefix+"SITE"],undefined);
    const pool = localPool("bookmark_custodian",peer);
    try {
      const result = await pool.query(
        "SELECT current_user AS actor, rolsuper, rolbypassrls, rolcreatedb, rolcreaterole, " +
        "pg_has_role('bookmark_trial','MEMBER') AS owns FROM pg_roles WHERE rolname=current_user");
      assert.deepEqual(result.rows,[{actor:"bookmark_custodian",rolsuper:false,
        rolbypassrls:false,rolcreatedb:false,rolcreaterole:false,owns:false}]);
      const denied = [
        "SELECT * FROM sdv_site.submissions LIMIT 0",
        "UPDATE sdv_site.bookmark_owners SET verified=false WHERE false",
        "DELETE FROM trial.removed WHERE false",
        "DELETE FROM trial.events WHERE false",
      ];
      if (peer) denied.push("UPDATE trial.control SET phase='target' WHERE false",
        "DELETE FROM sdv_site.bookmarks WHERE false");
      for (const sql of denied) await assert.rejects(pool.query(sql),{code:"42501"});
    } finally {
      await pool.end();
    }
  }
}

async function recover(restored: boolean, custody = false) {
  // A cold source backup taken after sealing is safe to catch up, never to
  // activate on age alone. A restarted current receiver must not apply twice.
  await assert.rejects(writeBatch("returned",[save(253,c)]));
  if (restored) await assert.rejects(relayPage(true,true));
  assert.equal((await relayPage(true)).pending,0);
  if (custody) {
    // Losing the reply to the replay commit must not duplicate the three events.
    assert.equal((await relayPage(true)).pending,0);
    assert.equal(await locked(async (_,state)=>state.applied),255);
  } else if (restored) {
    // Rotate the verified subject on the peer after the backup. Block stale ownership.
    const next = "subject-" + "d".repeat(32);
    const rotate = (peer: boolean) => locked(db => db.query(
      "UPDATE sdv_site.bookmark_owners SET subject=$1 WHERE actor=$2", [next, c.actor]), peer);
    await rotate(true);
    await assert.rejects(relayPage(true,true), /Bookmark stream held/);
    await assert.rejects(writeBatch("returned",[save(253,c)]));
    await rotate(false);
  }
  assert.deepEqual(await relayPage(true,true),{pending:0,trafficAuthorized:false});
  await assert.rejects(writeBatch("target",[save(253,c)],true));
  await assert.rejects(writeBatch("returned",[save(253,a)]));
  await assert.rejects(writeBatch("returned",[save(253,b)]));
  await assert.rejects(writeBatch("returned",[save(251,c)]));
  await writeBatch("returned",[save(253,c)]);
  const result = await locked(db=>db.query("SELECT id FROM trial.legacy ORDER BY id"));
  assert.deepEqual(result.rows.map(r=>r.id),[id(252),id(253)]);
}

const phase = process.env.BOOKMARK_TRIAL_RELAY;
test("relay an independent journal between two disposable clusters",
  {skip:!phase},async()=>{
    if (phase==="start") return start();
    if (phase==="forward") return forward();
    if (phase==="reverse") return reverse();
    if (phase==="custody") {
      await checkCustody();
      return recover(true,true);
    }
    if (phase==="unavailable") {
      // The receiving cluster is stopped. Keep the sealed target closed.
      await assert.rejects(relayPage(true,true));
      await assert.rejects(writeBatch("target",[save(253,c)],true));
      assert.equal(await locked(async (_,state)=>state.phase,true),"frozen");
      return;
    }
    if (phase==="restore" || phase==="resume") return recover(phase==="restore");
    assert.equal(phase,"all");
    await start();
    await forward();
    await reverse();
    await recover(false);
  });
