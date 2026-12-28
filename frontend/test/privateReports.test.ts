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


test("recovery actions come from owner schedules without requiring email", async () => {
  const job = { query_id:id, status:"weekly_expired", next_at:null, last_at:null, zone:"UTC", hour:8, weekday:0 };
  const res = await privateReportPost(request({action:"list"}),{ ...deps, send:async call => {
    if (call.path === "/v1/me/reports") return new Response("",{status:404});
    const body = call.body as { action: string };
    return Response.json({items:body.action==="recovery" ? [{query_id:id,next_action:"resume",secret:token}] : [job]});
  }});
  assert.deepEqual(await res.json(), { mail:{ items:[], available:false }, jobs:[{...job,next_action:"resume"}] });
  for (const action of ["resume","retry"]) {
    const out = await privateReportPost(request({action,id}),{ ...deps,send:async call => {
      assert.deepEqual(call,{ path:"/v1/me/schedules", method:"POST", owner:"email:me@example.org", body:{action,id} });
      return new Response("",{status:409});
    }});
    assert.equal(out.status,409);
  }
});

test("weekly reports require a weekday, reject injected owners and strip private fields", async () => {
  const body = { action:"weekly", id, hour:9, zone:"UTC", weekday:1 };
  assert.equal((await privateReportPost(request({...body,weekday:null}),deps)).status,400);
  assert.equal((await privateReportPost(request({...body,owner:"x"}),deps)).status,400);
  const out = await privateReportPost(request(body),{...deps,send:async call=>{
    assert.equal(call.path,"/v1/me/schedules");
    return Response.json({});
  }});
  assert.equal(out.status,200);
  const report = {source_date:"2026-12-01",points:{A:82,B:80},change:{A:1,B:null}};
  const comparison = await privateReportPost(request({action:"comparison",id}),{ ...deps,send:async () =>
    Response.json({query_id:id,stale:true,report:{ ...report,secret:token }})});
  assert.deepEqual(await comparison.json(),{query_id:id,stale:true,report});
  assert.equal(comparison.headers.get("cache-control"),"private, no-store");
});
