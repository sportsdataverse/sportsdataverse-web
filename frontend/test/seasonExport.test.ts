import test from "node:test";
import assert from "node:assert/strict";
import { seasonExport } from "../lib/seasonExport.ts";

const req = (format:string,table="schedule") => new Request("https://site.test/", {
  method:"POST", body:new URLSearchParams({format,table,league:"cfb",season:"2025",owner:"gh:other"}),
});
const deps = {enabled:true, owner:async () => "gh:customer"};
for (const [format,type] of [["csv","text/csv"],["parquet","application/vnd.apache.parquet"]]) {
  test("streams and cancels " + format, async () => {
    let cancelled = false;
    const stream = new ReadableStream({cancel(){cancelled=true;}});
    const request = req(format);
    const r = await seasonExport(request,{...deps,send:async call => {
      assert.equal(call.path,"/v1/me/workspace/export/cfb/schedule?season=2025&format="+format);
      assert.equal(call.owner,"gh:customer");
      assert.equal(call.signal,request.signal);
      return new Response(stream,{headers:{"content-type":type,"set-cookie":"private"}});
    }});
    assert.equal(r.status,200);
    assert.equal(r.headers.get("set-cookie"),null);
    assert.ok(r.headers.get("content-disposition")?.includes("cfb_schedule_2025."+format));
    await r.body!.cancel();
    assert.ok(cancelled);
  });
}
test("plan denials, invalid paths and expired sessions never return files", async () => {
  const deny = {...deps,send:async () => new Response("hidden",{status:403})};
  assert.equal((await seasonExport(req("csv"),deny)).status,403);
  assert.equal((await seasonExport(req("csv","../api"),deny)).status,400);
  assert.equal((await seasonExport(req("json"),deny)).status,400);
  assert.equal((await seasonExport(req("csv"),{...deny,owner:async()=>undefined})).status,401);
});
