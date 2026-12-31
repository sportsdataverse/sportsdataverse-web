import assert from "node:assert/strict";
export default async function run(page,base){
  await page.goto(base+"/data/streaks",{waitUntil:"networkidle"});
  const main=page.locator("main");
  const select=(name,value)=>main.getByRole("combobox",{name,exact:true}).selectOption(value);
  await select("Season ending","2024");
  await select("Results","Losses");
  await select("Minimum games","10");
  await main.getByRole("button",{name:"Find streaks"}).press("Enter");
  const region=main.locator("#milestones");
  await region.getByText(/Length 28 · 1 reached/).waitFor();
  assert.equal(await region.locator("li").count(),19);
  await region.getByRole("link",{name:/Broken after 28/}).click();
  await main.locator("#run").getByText(/Detroit Pistons · 28 losses/).waitFor();
}
