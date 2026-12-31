import assert from "node:assert/strict";
export default async function run(page,base){
  await page.goto(base+"/data/rest",{waitUntil:"networkidle"});
  const main=page.locator("main");
  const select=async value=>{
    await main.getByRole("combobox",{name:"Days off",exact:true}).selectOption(value);
    await main.getByRole("button",{name:"Show report"}).press("Enter");
  };
  const pairs=main.locator("#pairs");
  await select("Back-to-back");
  await pairs.getByText(/13 pairs · 0 without/).waitFor();
  await pairs.getByText("Inspect paired games").click();
  assert.equal(await pairs.locator("ol a").count(),26);
  await select("Unknown");
  await pairs.getByText(/0 pairs · 1 without/).waitFor();
  assert.equal(await pairs.getByText("Download paired games CSV").count(),0);
}
