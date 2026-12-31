import test from "node:test";
import assert from "node:assert/strict";
import { measureParts,measureCoverage } from "../lib/measureParts.ts";
const options={delimiter:"_", prefix:false, name:"season", original:false};
test("retain compound field names and preserve leading zeroes",()=>{
  assert.deepEqual(measureParts("home_pts_001",options),["home_pts","001"]);
  assert.deepEqual(measureParts("001_home_pts",{...options,prefix:true,original:true}),["home_pts","001","001_home_pts"]);
  for (const key of ["points","_2020","points_","points_ "]) assert.deepEqual(measureParts(key,options),[]);
});
test("structural gaps depend on headers only",()=>{
  const r=measureCoverage(["x_1","x_2","y_1"].map(h=>measureParts(h,options)));
  assert.deepEqual(r.missing,[{metric:"y",level:"2"}]);
});
