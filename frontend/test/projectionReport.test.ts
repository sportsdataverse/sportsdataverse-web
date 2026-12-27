import test from "node:test";
import assert from "node:assert/strict";
import { availableProjections, compareBox, compareCollege, projectionPost } from "../lib/projectionReport.ts";
import type { WorkspaceDeps } from "../lib/workspace.ts";

const game = "0022500013", season = 2026, today = "2026-05-01";
const original = {game_id:game, game_date:"2026-01-11", season, player_id:7, player_name:"A",
  as_of:"2026-01-10", proj_pts:18.5, proj_reb:3, proj_ast:null, play_prob:0.85};
const result = {game_id:game, season, player_id:7, wl:"W", pts:21, reb:0, ast:3};
const request = () => new Request("http://localhost", {
  method:"POST", body:JSON.stringify({league:"nba_stats",season,game}),
});

test("original forecasts remain dated, actuals match by player not row order, real zeros are retained",()=>{
  const [r] = compareBox([original],[{...result,player_id:8,pts:11},result],season,game,today);
  assert.deepEqual([r.Forecast,r["Points projected"],r["Points actual"],r["Points absolute error"]],["2026-01-10",18.5,21,2.5]);
  assert.equal(r["Rebounds actual"],0);
  assert.equal(r["Assists projected"],null);
  assert.equal(r["Assists absolute error"],null);
  assert.throws(()=>compareBox([original],[{...result,game_id:"99"}],season,game,today));
});

test("future games, missing coverage, late forecasts and unfinished games are not graded",()=>{
  for (const row of [
    compareBox([original],[result],season,game,"2026-01-10")[0],
    compareBox([original],[],season,game,today)[0],
    compareBox([{...original,as_of:"2026-01-12"}],[result],season,game,today)[0],
    compareBox([original],[{...result,wl:null}],season,game,today)[0],
  ]) assert.equal(row["Points absolute error"],null);
});

test("college outlook uses only final regular season wins",()=>{
  const club = {team_id:"2",team:"Example",season,opening_date:"2025-11-05",forecast_date:"2025-10-05",
    proj_wins:18.6,actual_wins:17,is_final:true};
  const [final,pending] = compareCollege([club,{...club,team_id:"3",is_final:false}],season,today);
  assert.equal(final["Wins absolute error"],1.6);
  assert.equal(pending["Actual wins"],null);
  assert.equal(pending["Wins absolute error"],null);
});

function deps(tier:string,features:string[],paths:string[]):WorkspaceDeps {
  return {enabled:true,owner:async()=>"a",send:async({path,owner})=>{
    paths.push(path);
    if (path.endsWith("/usage")) return Response.json({owner,tier,features,metered:true});
    if (path.endsWith("/tables")) return Response.json({tables:path.includes("nba_stats") ?
      ["projected_box","player_game_logs"]:[]});
    return Response.json({data:path.includes("player_game_logs")?[result]:[original]});
  }};
}

test("Free and missing entitlements stop before catalog and forecast reads",async()=>{
  for (const [tier,rights] of [["free",["player_projections"]],["pro",[]]] as const) {
    const paths:string[]=[];
    const response=await projectionPost(request(),deps(tier,[...rights],paths));
    assert.equal(response.status,403);
    assert.deepEqual(paths,["/v1/me/usage"]);
    assert.equal(response.headers.get("cache-control"),"private, no-store");
  }
});

test("a missing game-log source preserves forecasts and suppresses grades", async()=>{
  const account=deps("scale",["player_projections"],[]);
  const send=account.send;
  account.send=async call=> {
    if (call.path.includes("player_game_logs")) throw Error("unavailable");
    return send(call);
  };
  const r=await projectionPost(request(),account);
  const {rows,notice}=await r.json();
  assert.equal(r.status,200);
  assert.equal(rows[0]["Points projected"],18.5);
  assert.equal(rows[0]["Points absolute error"],null);
  assert.match(notice,/projections only/);
});

test("catalog filters available sources, a completed game takes two bounded reads",async()=>{
  const paths:string[]=[];
  const account=deps("plus",["player_projections"],paths);
  assert.deepEqual(await availableProjections(account),["nba_stats"]);
  const response=await projectionPost(request(),account);
  assert.equal(response.status,200);
  const queries=paths.filter(p=>p.includes("/query/"));
  assert.equal(queries.length,2);
  assert.ok(queries.every(p=>p.includes("game_id="+game)&&p.includes("limit=")));
  assert.equal((await response.json()).rows[0]["Points actual"],21);
});
