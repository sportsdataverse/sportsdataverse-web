import assert from "node:assert/strict";

export default async function review(page,base) {
  await page.goto(base+"/data/drift",{waitUntil:"networkidle"});
  const main = page.locator("main");
  await main.getByRole("button",{name:"Try practice files"}).click();
  const region = main.getByRole("region",{name:"Value changes"});
  await region.getByText(/Total variation distance 33.33%/).waitFor();
  await region.getByLabel("Value presence").selectOption("Gone");
  await region.getByText(/1 distinct values in view/).waitFor();
  await region.getByLabel(/Reveal values/).check();
  assert.match(await region.locator("li").innerText(),/002/);
}
