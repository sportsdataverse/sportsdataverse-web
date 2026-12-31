import test from "node:test";
import assert from "node:assert/strict";
import { squarePath } from "@sportsdataverse/sdvplot/bins";
import { chartLook, chartSchema, chartSvg, palettes, pointRows, seasonCaption, markSide } from "../lib/chartStudio.ts";
import { initialQuery } from "../lib/workspaceQuery.ts";

function luminance(color: string) {
  const [r,g,b] = [1,3,5].map(i=>parseInt(color.slice(i,i+2),16)/255)
    .map(v=>v <= 0.04045 ? v / 12.92 : ((v+0.055)/1.055)**2.4);
  return 0.2126*r + 0.7152*g + 0.0722*b;
}
test("each light and dark cohort has at least 3:1 contrast against its plot", () => {
  for (const { fills,background } of Object.values(palettes)) {
    for (const fill of fills) {
      const values = [fill,background].map(luminance);
      assert.ok((Math.max(...values)+0.05)/(Math.min(...values)+0.05) >= 3,fill);
    }
  }
});

test("selected source rows, zero guides, equal square area, separate outlines and escaped captions", () => {
  const rows = [{team:"Skipped"},{team:"A",rank:4,season:2023},{team:"B",rank:5,season:2024},{team:"C",season:2025}];
  const sources = [2,3,4];
  const chart = chartSchema.parse({query:initialQuery("nba","teams"), x:"x", y:"y", xUnit:"", yUnit:"",
    mode:"scatter",points:[{x:-1,y:3,season:2023},{x:5,y:0,season:2024},{x:1,y:-2,season:2025}]});
  const season = seasonCaption(rows,sources);
  assert.equal(season,"Season 2023, 2024, 2025");
  assert.deepEqual(pointRows(chart,rows,sources).map(p=>[p.source,p.team,p.rank]),[[2,"A","4"],[3,"B","5"],[4,"C",""]]);
  const look = chartLook.parse({width:1500,font:"serif",theme:"light",season,exclusions:"<script>"});
  const svg = chartSvg(chart,undefined,look);
  assert.match(svg,/stroke-dasharray="3 2"/);
  assert.match(svg,/stroke-dasharray="none"/);
  assert.doesNotMatch(svg,/<script>/);
  assert.equal(svg.split(">0</text>").length-1,2);
  for (const image of [svg,chartSvg(chart,undefined,{...look,width:1920},2)]) {
    assert.equal(image.split(squarePath(markSide)).length-1,6);
  }
});
