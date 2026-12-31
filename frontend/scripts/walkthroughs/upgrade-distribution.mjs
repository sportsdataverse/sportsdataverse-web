import assert from "node:assert/strict";

export default async function review(page,base) {
  await page.goto(base+"/data/distribution",{waitUntil:"networkidle"});
  const main = page.locator("main");
  const button = name => main.getByRole("button",{name,exact:true});
  await button("Try practice scores").click();
  await main.getByRole("checkbox",{name:/Remove exact/}).check();
  await main.getByLabel("Lower score").fill("14");
  await main.getByLabel("Upper score").fill("16");
  await main.getByText("4 of 8 scores in band · 50.00%").waitFor();
  await main.getByLabel("Exclude both bounds").check();
  await main.getByText("1 of 8 scores in band · 12.50%").waitFor();
  await button("Use full range").click();
  await main.getByText("8 of 8 scores in band · 100.00%").waitFor();
  await main.getByLabel("Lower score").fill("60");
  assert.equal(await button("Save band CSV").count(),0);
  await button("Use P25 to P75").click();
}
