import test from "node:test";
import assert from "node:assert/strict";
import { privateReportPost, reportLink } from "../lib/privateReports.ts";

const id = "a".repeat(32);
const token = "b".repeat(64);
const payload = { action:"download", id, token };
const request = (body:object) => new Request("https://test.invalid/api/account/report", {
  method:"POST", headers:{"Content-Type":"application/json"},body:JSON.stringify(body),
});
const deps = {
  enabled:true, owner:async () => "email:me@example.org",
  send:async () => { throw Error("no call expected"); },
};

test("report fragments are strict and never authorize a read on their own", async () => {
  assert.deepEqual(reportLink("#"+id+"."+token),payload);
  assert.equal(reportLink("#"+id+"."+token+".extra"),null);
  assert.equal(reportLink("#"+id+"."+token+"\n"),null);
  assert.equal((await privateReportPost(request(payload),{...deps,enabled:false})).status,404);
  assert.equal((await privateReportPost(request(payload),{...deps,owner:async()=>undefined})).status,401);
  for (const body of [{...payload,owner:"gh:other"},{action:"enable",id,email:"other"},{action:"save",id,hour:26,zone:"UTC",weekday:null}]) {
    assert.equal((await privateReportPost(request(body),deps)).status,400);
  }
});

test("download preserves bytes and uses only session ownership", async () => {
  const json='{"data":[{"id":9007199254740993}]}';
  const res=await privateReportPost(request(payload),{...deps,send:async call=>{
    assert.deepEqual(call,{owner:"email:me@example.org",method:"POST",path:"/v1/me/reports",body:payload});
    return new Response(json,{headers:{"Content-Type":"application/json"}});
  }});
  assert.match(res.headers.get("content-disposition")!,/attachment/);
  assert.equal(res.headers.get("cache-control"),"private, no-store");
  assert.equal(await res.text(),json);
});

test("schedule commands go to separate endpoints and refusals stay private",async()=>{
  for(const action of ["enable","disable","pause"]) {
    const res=await privateReportPost(request({action,id}),{...deps,send:async call=>{
      assert.equal(call.path,action==="pause"?"/v1/me/schedules":"/v1/me/reports");
      return new Response("private",{status:403});
    }});
    assert.equal(res.status,403);
    assert.deepEqual(await res.json(),{});
  }
});

test("stop is available during a scheduler outage and the list drops secrets",async()=>{
  const row={query_id:id,state:"sent",attempts:1,attempted_at:null};
  const res=await privateReportPost(request({action:"list"}),{...deps,send:async call=>
    call.path==="/v1/me/reports"?Response.json({items:[{...row,secret:token}],available:false}):new Response("",{status:404})});
  assert.deepEqual(await res.json(),{mail:{items:[row],available:false},jobs:null});
});
