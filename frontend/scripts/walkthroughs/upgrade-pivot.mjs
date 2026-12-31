import assert from "node:assert/strict";

export default async function review(page,base) {
  await page.goto(base+"/data/pivot",{waitUntil:"networkidle"});
  const main = page.locator("main");
  await main.getByRole("button",{name:"Try practice scores"}).click();
  await main.getByRole("button",{name:"Build pivot"}).click();
  const region = main.getByRole("region",{name:"Pivot comparison"});
  await region.getByLabel("Change type").selectOption("Absent pair");
  await region.getByText("2 rows in comparison · 1 comparable overall").waitFor();
  await region.getByRole("button",{name:"Reverse comparison"}).click();
  assert.equal(await region.getByLabel("Baseline").inputValue(),"1");
}
