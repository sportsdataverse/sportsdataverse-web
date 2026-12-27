import assert from "node:assert/strict";
import test from "node:test";
import { transferPost } from "../lib/transferReport.ts";

const team = { season: 2026, model_version: "test-v1", team_id: "fixture", transfers_in: 1, transfers_out: 3,
  net_transfer_talent: -2, prior_adj_em: 7, pred_em_delta: -0.5 };
const portal = { season: 2026, name: "Example", source: "on3", from_school: "A", to_school: "B",
  status: "Committed", ...{ pred_em_delta: 9, nil_value: 123 } };
const features = ["transfer_portal","transfer_fit"];

async function run(view: string, tier = "pro", rights = features, version = "test-v1", rows: unknown[] = [team], owner = "a") {
  const paths: string[] = [];
  const req = new Request("https://example.test", {method:"POST", body: JSON.stringify({league:"mbb",season:2026,view})});
  const r = await transferPost(req,{ enabled:true, owner:async()=>"a", send:async call => {
    paths.push(call.path);
    if (call.path.endsWith("usage")) return Response.json({owner,tier,features:rights,metered:true});
    if (call.path.endsWith("tables")) return Response.json({tables:["transfer_impact","portal_entries"]});
    return Response.json({ data:rows });
  }}, {mbb:version});
  return { r, paths, data:await r.json() };
}

test("impact requires a matching owner, approved release, Developer and both permissions", async () => {
  for (const result of [
    await run("impact","free"), await run("impact","plus"), await run("impact","pro",["transfer_portal"]),
    await run("impact","scale",features,""), await run("impact","team",features,"v1", [team], "b"),
  ]) {
    assert.equal(result.r.status,403);
    assert.equal(result.paths.length,1);
    assert.equal(result.r.headers.get("cache-control"),"private, no-store");
    assert.equal(result.data.rows,undefined);
  }
});

test("Hobby portal selects and returns public portal fields only", async () => {
  const {paths,data,r} = await run("portal","plus",["transfer_portal"],"",[portal]);
  assert.equal(r.status,200);
  assert.match(paths[2],/portal_entries\?season=2026/);
  assert.doesNotMatch(paths[2],/pred_em|nil_value/);
  assert.deepEqual(data.rows,[{Player:"Example",From:"A",Destination:"B",Status:"Committed",Source:"on3"}]);
});

test("approved version returns the original margin change, rejects duplicate and cross-season rows",async()=>{
  const {data} = await run("impact");
  assert.equal(data.version,"test-v1");
  assert.equal(data.rows[0]["Projected change"],team.pred_em_delta);
  for(const rows of [[team,team],[{...team,season:2025}],[{...team,model_version:"stale"}],[portal]]) {
    assert.equal((await run("impact","scale",features,"test-v1",rows)).r.status,502);
  }
});
