import test from "node:test";
import assert from "node:assert/strict";
import { leaderboard, parseView, statsPost, viewPath, type StatView } from "../lib/statTables.ts";

const view: StatView = {league:"nba",season:2024,minutes:500,rank:"pts",columns:["ast"]};
const rates = [20,15,20,9,null].map((pts,i) => ({athlete_id:i+1,minutes:i===3?499:500,pts,ast:4}));
const players = [{athlete_id:1,full_name:"A"}];
const req = () => new Request("https://site.test",{method:"POST",body:JSON.stringify(view)});
test("view links reproduce filters, ranks, ties, minimums and comparison group", () => {
  const url = new URL(viewPath(view),"https://site.test");
  const restored = parseView(Object.fromEntries(url.searchParams));
  assert.deepEqual(restored,view);
  const rows = leaderboard(restored!,rates,players);
  assert.deepEqual(rows.map(r=>[r.Player,r.Rank,r.Percentile]),[["A",1,100],["Player 3",1,100],["Player 2",3,33.3]]);
  assert.deepEqual(Object.keys(rows[0]),["Rank","Player","Minutes","Percentile","Points","Assists"]);
  assert.deepEqual(leaderboard(view,[],[]),[]);
});
test("reopening rechecks current account access before requesting any rows", async () => {
  for (const tier of ["free","academic","plus","internal"]) {
    const paths:string[] = [];
    const r = await statsPost(req(),{enabled:true,owner:async () => "gh:a",send:async ({path})=>{
      paths.push(path);
      if (path==="/v1/me/usage") return Response.json({owner:"gh:a",metered:true,tier});
      assert.match(path,/season=2024/);
      return Response.json({data:path.includes("player_core") ? players:rates});
    }});
    assert.equal(r.status,tier==="plus"?200:403);
    assert.equal(paths.length,tier==="plus"?3:1);
    if (r.ok) assert.deepEqual((await r.json()).rows,leaderboard(view,rates,players));
  }
});
test("refuses truncated seasons rather than calculating misleading percentiles",async()=>{
  const r = await statsPost(req(),{enabled:true,owner:async()=>"gh:a",send:async ({path})=>
    Response.json(path.endsWith("usage") ? {owner:"gh:a",metered:true,tier:"team"}:{data:Array(5000).fill(rates[0])})});
  assert.equal(r.status,422);
});

test("rejects incomplete filters and compares rates before display rounding", () => {
  const params = Object.fromEntries(new URL(viewPath(view),"https://site.test").searchParams);
  assert.equal(parseView({...params, minutes:""}),null);
  assert.equal(parseView({...params, rank:"unknown"}),null);
  const values = [4.0001,4.0002].map((pts_per36,i)=>({athlete_id:i+1,minutes:500,pts_per36}));
  const rows = leaderboard({...view,rank:"pts_per36"},values,[]);
  assert.deepEqual(rows.map(r=>[r.Player,r.Rank]),[["Player 2",1],["Player 1",2]]);
});

test("rejects stale owner or disabled metering without a data read",async()=>{
  for (const usage of [{owner:"gh:b",metered:true},{owner:"gh:a",metered:false}]) {
    const r = await statsPost(req(),{enabled:true,owner:async()=>"gh:a",send:async ({path})=>{
      assert.equal(path,"/v1/me/usage");
      return Response.json({...usage,tier:"scale"});
    }});
    assert.equal(r.status,403);
    assert.equal(r.headers.get("Cache-Control"),"private, no-store");
  }
});

test("duplicate identifiers prevent ranking even when one ID is text",async()=>{
  const r = await statsPost(req(),{enabled:true,owner:async()=>"gh:a",send:async ({path})=>
    Response.json(path.endsWith("usage") ? {owner:"gh:a",metered:true,tier:"scale"}:
      {data:[rates[0],{...rates[0],athlete_id:"1"}]})});
  assert.equal(r.status,422);
});
