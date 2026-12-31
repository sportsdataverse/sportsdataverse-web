import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { chartPost } from "../lib/chartExport.ts";
import { chartLook, chartSchema, pointRows } from "../lib/chartStudio.ts";
import { companion, inspectMarks, publicationBundle } from "../lib/chartPublication.ts";
import { initialQuery } from "../lib/workspaceQuery.ts";

const chart = chartSchema.parse({
  query:initialQuery("nba","teams"), x:"x", y:"y", xUnit:"games", yUnit:"yd", mode:"scatter",
  points:[{x:-2,y:3,season:2024},{x:8,y:-1,season:2025}],
});
const look = chartLook.parse({width:1920, font:"sans-serif", theme:"dark", season:"2024, 2025", exclusions:"X only 1"});

test("raster centers agree with the display projection and detect a deliberate offset", async () => {
  const post = (width: number) => chartPost(new Request("https://example.org",{
    method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({format:"png",chart,look:{...look,width}}),
  }), { enabled:true, owner:async()=>"test",send:async()=>Response.json({tier:"scale",metered:true,owner:"test"}) });
  assert.equal((await post(9000)).status,400);
  for (const width of [1500,1920] as const) {
    const response = await post(width);
    const image = sharp(Buffer.from(await response.arrayBuffer()));
    const {data,info} = await image.removeAlpha().raw().toBuffer({resolveWithObject:true});
    assert.equal(info.width,width);
    assert.equal(info.height,width*2/3);
    const pixel = (x:number,y:number) => [...data.subarray((y*width+x)*3,(y*width+x+1)*3)];
    assert.deepEqual(inspectMarks(chart,{...look,width},pixel).shifted,[]);
    assert.deepEqual(inspectMarks(chart,{...look,width},(x,y)=>pixel(x+20,y)).shifted,[1,2]);
  }
});

test("one revision identifies image, plotted observations and editable description", async () => {
  const plotted = pointRows(chart,[{team:"Skip"},{team:"=A, B"},{team:"West"}],[2,3]);
  const {data,citation} = companion(chart,look,plotted,"id-1","Manual description");
  assert.match(data,/"id-1","2","'=A, B"/);
  assert.doesNotMatch(data,/Skip/);
  assert.equal(data.split("\r\n").length,3);
  assert.match(citation,/Manual description/);
  const image = new Blob(["png"]);
  const bundle = Buffer.from(await publicationBundle("id-1",image,data,citation).arrayBuffer());
  assert.equal(bundle.length%512,0);
  assert.ok(bundle.includes(data) && bundle.includes(citation));
  for (const file of ["chart.png","citation.txt","points.csv"]) assert.ok(bundle.includes("id-1/" + file));
  assert.throws(()=>publicationBundle("../id",image,data,citation));
});
