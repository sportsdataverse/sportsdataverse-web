import test from "node:test";
import assert from "node:assert/strict";
import { scoutingPost, type ReportStore } from "../lib/scoutingReport.ts";
import { scoutingStore } from "../lib/scoutingStore.ts";

const id = "ed234905-87bb-463f-ad12-e67cdf49cc85";
const members = new Map([["a","editor"], ["b","viewer"]]);
const row = {
  player_1:"A", player_2:"B", player_3:"C", player_4:"D", player_5:"E",
  team_id:"7", season:2025, poss:80, net_rtg:3.25, raw:"DO NOT FORWARD",
};
const doc = {
  id, organization:"org1", active:true, expiresAt:"2099-01-01T00:00:00Z", note:"Private", revision:2,
  opponent:"North", league:"mbb", season:2025, teamId:"7", exportAllowed:false,
  lineups:{approved:true, asOf:"2025-03-04", rows:[row]},
  transfer:{approved:true, team_id:"7", season:2025, model_version:"v2", asOf:"2025-02-02",
    transfers_in:2, transfers_out:1, pred_em_delta:1.25},
};

function setup() {
  const data = structuredClone(doc);
  const store: ReportStore = {
    read: async owner => ({ ...data, owner, role: members.get(owner) }),
    save: async change => {
      assert.equal(change.organization,"org1");
      assert.equal(change.owner,"a");
      assert.equal(change.revision,data.revision);
      data.note = change.note;
      data.revision++;
      return true;
    },
  };
  const versions = { mbb:"v2" };
  const account = { tier:"commercial", features:["transfer_portal","transfer_fit"] };
  const call = (owner = "a", body: object = {action:"read"}, site = "same-origin") =>
    scoutingPost(new Request("https://app.test/api/account/scouting",{
      method:"POST", headers:{"sec-fetch-site":site,"content-type":"application/json"}, body:JSON.stringify({id,...body}),
    }),{owner: async () => owner, enabled:true, store, versions,
      send: async () => Response.json({...account,owner})});
  return { call,data,account,versions,store };
}
const save = { action:"save", revision:2, note:"Guard the corner" };

test("an editor and a viewer share a dated snapshot and notes without raw source or membership fields",async()=>{
  const { call } = setup();
  assert.equal((await call("a",save)).status,200);
  const res = await call("b");
  assert.match(res.headers.get("cache-control")!,/no-store/);
  const report = await res.json();
  assert.equal(report.note,save.note);
  assert.equal(report.editable,false);
  assert.equal(report.asOf,doc.lineups.asOf);
  assert.equal(report.impact.asOf,doc.transfer.asOf);
  assert.equal(report.rows[0]["Net rating"],3.25);
  assert.doesNotMatch(JSON.stringify(report),/org1|owner|DO NOT FORWARD/);
  assert.equal((await call("b",save)).status,404);
  assert.equal((await call("a",save)).status,409);
});

test("copied link, forged fields, cross-site saves and stale memberships cannot grant access",async()=>{
  const { call,data,account } = setup();
  assert.equal((await call("other")).status,404);
  assert.equal((await call("b",{...save,role:"editor"})).status,400);
  assert.equal((await call("a",save,"cross-site")).status,403);
  assert.equal((await call("a",{...save,note:"x".repeat(4001)})).status,400);
  data.active=false;
  assert.equal((await call()).status,404);
  data.active=true;
  data.expiresAt="2000-01-01T00:00:00Z";
  assert.equal((await call()).status,404);
  data.expiresAt=doc.expiresAt;
  account.tier="team";
  assert.equal((await call()).status,404);
});

test("unapproved transfer fields and derived notes never reach a restricted viewer",async()=>{
  const { call,account,versions,data } = setup();
  for (const restrict of [() => {versions.mbb="v3";}, () => {versions.mbb="v2"; account.features=[];},
    () => {account.features=["transfer_fit","transfer_portal"]; data.transfer.approved=false;}]) {
    restrict();
    const report = await (await call()).json();
    assert.equal(report.impact,null);
    assert.equal(report.note,null);
    assert.equal(report.rows.length,1);
    assert.equal((await call("a",save)).status,404);
  }
});

test("export is evaluated on the server on each request",async()=>{
  const { call,data } = setup();
  const download = () => call("b",{action:"export"});
  assert.equal((await download()).status,404);
  data.exportAllowed=true;
  const r = await download();
  assert.match(r.headers.get("content-disposition")!,/attachment/);
  assert.equal((await r.json()).note,"Private");
  data.transfer.season++;
  assert.equal((await download()).status,404);
});

test("mismatched team, future snapshots and unsupported lineups fail closed",async()=>{
  const { call,data } = setup();
  data.lineups.rows[0].poss=0;
  assert.equal((await (await call()).json()).rows[0]["Net rating"],null);
  data.lineups.rows[0].team_id="8";
  assert.equal((await call()).status,404);
  data.lineups.rows[0].team_id="7";
  data.lineups.asOf="2099-01-01";
  assert.equal((await call()).status,404);
  data.lineups.asOf=doc.lineups.asOf;
  data.lineups.approved=false;
  assert.equal((await call()).status,404);
});

test("Mongo update rechecks organization, membership, contract expiry and revision at write time",async()=>{
  const store = scoutingStore({
    async findOne() { return {...doc,_id:id,expiresAt:new Date(doc.expiresAt),members:[{owner:"a",role:"editor"}]}; },
    async updateOne(filter: Record<string, unknown>, operation: object) {
      assert.equal(filter._id,id);
      assert.deepEqual(filter.members,{$elemMatch:{owner:"a",role:"editor"}});
      assert.equal(filter.organization,"org1");
      assert.equal(filter.active,true);
      assert.ok((filter.expiresAt as {$gt:Date}).$gt instanceof Date);
      assert.equal(filter.revision,2);
      assert.deepEqual(operation,{$set:{note:"hello"},$inc:{revision:1}});
      return {modifiedCount:0};
    },
  } as unknown as Parameters<typeof scoutingStore>[0]);
  assert.equal(await store.read("other",id),null);
  assert.equal(await store.save({owner:"a",organization:"org1",id,note:"hello",revision:2}),false);
});
