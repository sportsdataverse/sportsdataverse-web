import assert from "node:assert/strict";

export default async function review(page,base) {
  await page.goto(base+"/data/form",{waitUntil:"networkidle"});
  const main = page.locator("main");
  const button = name => main.getByRole("button",{name,exact:true});
  await main.getByRole("combobox",{name:"Games per window"}).selectOption("5");
  await main.getByRole("combobox",{name:"Measure",exact:true}).selectOption("Allowed");
  await main.getByLabel("Fixed target").fill("110");
  await button("Show form").click();
  const section = main.locator("#targets");
  await section.getByText(/^69 of 89 · 77.5%/).waitFor();
  await section.locator("summary").click();
  assert.equal(await section.locator("ol li").count(),20);
  const csv = await section.getByRole("link",{name:"Download target history CSV"}).getAttribute("href");
  assert.match(csv,/target=110&end=.+&detail=targets/);
  await section.getByRole("link",{name:/Largest shortfall · 5.60/}).click();
  await section.getByRole("heading",{name:"Target history through 2024-11-19"}).waitFor();
  await section.getByRole("link",{name:"Use prior blocks instead"}).click();
  await section.getByRole("link",{name:"Inspect benchmark block"}).waitFor();
  assert.equal(await main.getByLabel("Fixed target").inputValue(),"");
}
