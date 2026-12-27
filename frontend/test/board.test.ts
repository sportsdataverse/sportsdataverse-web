import test from "node:test";
import assert from "node:assert/strict";
import { boardKey, boardPost } from "../lib/boardAccess.ts";
import { blank, boardSchema, follow, matches, templates, type Entity } from "../lib/board.ts";
const secret="private test fixture";
const original: Entity = {league:"nba",kind:"player",id:"45",label:"New team"};
const panels = templates.map(({name,query})=>({name,query,id:crypto.randomUUID(),note:"Private test note"})).reverse();
const saved = {...blank,panels,lists:[{name:"Summer",id:crypto.randomUUID(),items:[original]}]};
function setup() {
  const paths:string[]=[];
  const state={owner:"a",tier:"plus"};
  const post=(data:unknown,key=boardKey(state.owner,secret))=>boardPost(new Request("https://site.test",{
    method:"POST",headers:{"x-board":key,"content-type":"application/json","sec-fetch-site":"same-origin"},body:JSON.stringify(data),
  }),{secret,owner:async()=>state.owner,enabled:true,send: async call=>{
    paths.push(call.path);
    if(call.path.endsWith("usage"))return Response.json({...state,metered:true,features:[]});
    if(call.path.includes("/nba/"))return new Response(null,{status:403});
    return Response.json({data:[{season:2024}]},{headers:{"last-modified":"Sun, 18 May 2025 12:00:00 GMT"}});
  }});
  return {state,paths,post};
}
test("encrypted dashboard reopens for the owner with layout, notes, watches and filters intact",async()=>{
  const {post,state} = setup();
  const {token} = await (await post({action:"save",board:saved})).json();
  assert.ok(token && !token.includes("Private test note"));
  assert.deepEqual(await (await post({action:"open",token})).json(),saved);
  state.owner="b";
  assert.equal((await post({action:"open",token})).status,400);
  assert.equal((await post({action:"save",board:saved},boardKey("a",secret))).status,403);
});
test("one failed panel cannot poison other panels and refresh rechecks account rights",async()=>{
  const {post,state,paths}=setup();
  const refresh=(i:number)=>post({action:"refresh",query:templates[i].query});
  assert.equal((await refresh(3)).status,403);
  const result=await (await refresh(0)).json();
  assert.equal(result.data[0].season,2024);
  assert.match(result.modified,/May/);
  state.tier="free";
  assert.equal((await refresh(0)).status,403);
  assert.equal(paths.at(-1),"/v1/me/usage");
  assert.equal((await post({action:"open",token:null})).status,403);
});
test("follow is idempotent across teams, list filtering respects league and kind",()=>{
  const items=follow([{...original,label:"Previous team"}],original);
  assert.deepEqual(items,[original]);
  assert.deepEqual(matches([{athlete_id:45},{team_id:"45"}],"nba",items),[{athlete_id:45}]);
  assert.deepEqual(matches([{athlete_id:45}],"wnba",items),[]);
  assert.equal(boardSchema.safeParse({...saved,lists:[]}).success,true);
  assert.equal(boardSchema.safeParse({...saved,panels:[...panels,panels[0]]}).success,false);
  assert.equal(boardSchema.safeParse({...saved,results:[]}).success,false);
});
