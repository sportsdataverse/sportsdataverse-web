import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { acceptLogo, resolveStyle, type Theme } from "../lib/brandThemes.ts";
import { themePost, themeScope } from "../lib/brandAccess.ts";
import { chartSchema, chartSource, chartSvg } from "../lib/chartStudio.ts";
import { initialQuery } from "../lib/workspaceQuery.ts";
import { squarePath } from "@sportsdataverse/sdvplot/bins";

const secret = "test secret for isolated themes";
const logo = "data:image/png;base64,"+readFileSync("public/favicon/favicon-32x32.png").toString("base64");
const brand = {id:"test",name:"Test Team",colors:["#123456","#567890","#005599"],logo};
const config = JSON.stringify([{owner:"a",brand}]);
const account = {owner:"a",metered:true,tier:"pro",features:["bulk_export"]};
const scope = themeScope("a",account,secret,config)!;
const theme: Theme = {brand:"test",font:"serif",attribution:"A & B",showLogo:true};

function post(body: unknown, owner="a", key=scope.key, tier="pro", grants=config) {
  const request = new Request("https://example.test/api/account/chart/themes",{
    method:"POST", headers:{"content-type":"application/json","sec-fetch-site":"same-origin","x-theme":key},
    body:JSON.stringify(body),
  });
  return themePost(request,{enabled:true,owner:async()=>owner,secret,config:grants,
    send:async()=>Response.json({...account,owner,tier})});
}

test("approved themes are private, encrypted and rechecked after account or policy changes",async()=>{
  const r=await post({action:"save",theme});
  assert.equal(r.status,200);
  assert.match(r.headers.get("cache-control")!,/no-store/);
  const {token}=await r.json();
  assert.ok(!token.includes("A & B"));
  const open={action:"open",token};
  assert.deepEqual(await (await post(open)).json(),theme);
  const other=themeScope("b",{...account,owner:"b"},secret,config)!;
  assert.deepEqual(other.brands.map(b=>b.id),["sdv"]);
  assert.equal((await post(open,"b")).status,403);
  assert.equal((await post(open,"b",other.key)).status,403);
  assert.equal((await post(open,"a",scope.key,"plus")).status,403);
  assert.equal((await post(open,"a",scope.key,"pro","[]")).status,403);
  assert.equal((await post({action:"save",theme:{...theme,logo:"bad"}})).status,400);
  assert.equal(themeScope("a",{...account,features:[]},secret),null);
  assert.equal(themeScope("a",account,secret,config.replace(logo,"https://other.example/logo")),null);
  assert.equal(themeScope("a",account,undefined),null);
});

test("disabled pilot and missing owner grants refuse theme requests",async()=>{
  const deps={ enabled:false, secret, owner:async()=>"a", send:async()=>{throw Error("Unexpected lookup");} };
  const req=new Request("https://example.test/api/account/chart/themes",{method:"POST"});
  assert.equal((await themePost(req,deps)).status,404);
  assert.equal((await themePost(req,{...deps,enabled:true})).status,403);
  assert.equal(themeScope("other",account,secret),null);
  assert.equal(themeScope("a",{...account,metered:false},secret),null);
  assert.equal((await post({action:"save",theme:{...theme,brand:"not-approved"}})).status,403);
});

test("rejecting a different logo preserves the prior selection",()=>{
  const saved={...theme,showLogo:false};
  const grant=scope.brands[1];
  assert.equal(acceptLogo(saved,grant,logo+"x"),saved);
  assert.deepEqual(acceptLogo(saved,grant,logo),theme);
  assert.equal(resolveStyle(scope,{...theme,brand:"sdv"}),null);
});

test("trend and shot previews share attribution, square bins and immutable sources",()=>{
  const style=resolveStyle(scope,theme)!;
  for (const shots of [true,false]) {
    const c=chartSchema.parse({query:initialQuery("nba",shots?"shots":"scoring"),
      x:"x",y:"y",xUnit:"",yUnit:"",mode:shots?"scatter":"trend",
      points:[{x:1,y:2,season:null},{x:shots?1:3,y:2,season:null},{x:5,y:6,season:null}]});
    const svg=chartSvg(c,{...style,shots});
    for(const label of [...chartSource(c),"A &amp; B","font-family=\"serif\"","#123456",logo]) assert.ok(svg.includes(label));
    assert.ok(!chartSvg(c).includes(logo));
    if(shots) {
      assert.equal(svg.split(squarePath(15)).length-1,2);
      assert.match(svg,/2 attempts/);
    } else assert.match(svg,/<polyline/);
    assert.doesNotMatch(chartSvg(c,{...style,theme:{...theme,attribution:"<script>"}}),/<script>/);
  }
});
