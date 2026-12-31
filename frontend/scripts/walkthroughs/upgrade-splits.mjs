import assert from "node:assert/strict";
export default async function run(page,base){
  await page.goto(base+"/data/splits",{waitUntil:"networkidle"});
  const main=page.locator("main");
  await main.getByLabel("Split date").fill("2025-03-14");
  await main.getByRole("combobox",{name:"Designation",exact:true}).selectOption("Away");
  await main.getByRole("combobox",{name:"Sample per period",exact:true}).selectOption("Nearest 5");
  await main.getByRole("button",{name:"Compare periods"}).press("Enter");
  const region=main.locator("#pairs");
  await region.getByRole("link",{name:"Designation",exact:true}).click();
  await region.getByText(/By Designation · 5 pairs/).waitFor();
  await region.getByText("Inspect pairs in date order").click();
  assert.equal(await region.locator("ol a").count(),10);
  assert.match(await region.getByText("Download matched pairs CSV").getAttribute("href"),/basis=Designation&detail=pairs/);
}
