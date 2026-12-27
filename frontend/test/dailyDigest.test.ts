import assert from "node:assert/strict";
import test from "node:test";
import { digest, yesterday } from "../lib/dailyDigest.ts";
import { boardKey, boardPost } from "../lib/boardAccess.ts";
import { topics, type Board } from "../lib/board.ts";
const day="2025-12-31";
const list:Board["lists"][number]={id:crypto.randomUUID(),name:"Followed",
  rules:topics.map(topic=>({topic,minimum:3})),items:[{label:"Player",league:"mbb",kind:"player",id:"42"}]};
const row={approved:true,completed:true,day,entity:"mbb:player:42",namespace:"espn",version:"release.2",
  topic:"Injury",before:null,after:"Out"};
const rating={...row,topic:"Rating",before:100,after:103};
const entry={...row,topic:"Portal",after:"Committed",valuation:"excluded"};

test("one close per followed entity and topic with no unchanged or real-time rows",()=>{
  assert.equal(yesterday(new Date("2026-01-01T15:00Z")),day);
  const changes=digest([row,row,rating,{...row,after:"Out",before:"Out"},{...rating,after:102},
    {...row,day:"2026-01-01"},{...rating,completed:false},{...entry,approved:false},{...entry,after:"$5000"},
    {...entry,entity:"mbb:player:43"},entry], list,day,false);
  assert.deepEqual(changes.map(r=>r.Change),["Injury","Rating"]);
  assert.doesNotMatch(JSON.stringify(digest([entry],list,day,true)),/valuation|excluded/);
  assert.equal(digest([entry],list,day,true).length,1);
  assert.equal(digest([rating],{...list,rules:[]},day,true).length,0);
  assert.throws(()=>digest([rating,{...rating,after:105}],list,day,false),/Conflicting/);
});
test("numeric rules use absolute movement, season highs only rise",()=>{
  const rows=["Role","Depth","Workload","Season high"].map(topic=>({...rating,topic,before:8,after:4}));
  assert.deepEqual(digest(rows,list,day,true).map(r=>r.Change),["Role","Depth","Workload"]);
});
test("server rechecks current plan and omits unlicensed portal changes before loading",async()=>{
  const owner="member", secret="test";
  let reads=0;
  const call=(tier:string)=>boardPost(new Request("https://test.local",{
    method:"POST",headers:{"content-type":"application/json","sec-fetch-site":"same-origin","x-board":boardKey(owner,secret)},
    body:JSON.stringify({action:"digest",list}),
  }),{enabled:true,secret,owner:async()=>owner,send:async()=>Response.json({owner,tier,metered:true,features:[]}),
    daily:async(d,l,o)=>{
      reads++;
      assert.equal(o,owner);
      assert.equal(l.rules?.some(r=>r.topic==="Portal"),false);
      return [{...row,day:d},{...entry,day:d}];
    }});
  assert.equal((await call("free")).status,403);
  assert.equal(reads,0);
  assert.equal((await (await call("plus")).json()).rows.length,1);
});
