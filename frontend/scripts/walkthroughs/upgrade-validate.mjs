import assert from "node:assert/strict";

export default async function review(page,base) {
  await page.goto(base+"/data/validate",{waitUntil:"networkidle"});
  const main = page.locator("main");
  const button = name => main.getByRole("button",{name,exact:true});
  await button("Try practice scores").click();
  const check = main.getByRole("combobox",{name:"Check",exact:true});
  await check.selectOption("Unique");
  await button("Add rule").click();
  await main.getByRole("combobox",{name:"Field",exact:true}).selectOption("date");
  await check.selectOption("Date");
  await button("Add rule").click();
  await main.getByLabel(/Plan R1/).check();
  await main.getByText("1 fully covered · 1 partly covered · 0 untouched").waitFor();
  await main.getByLabel("Row group").selectOption("Partial");
  await main.getByText("Row 2 · R2",{exact:true}).waitFor();
  assert.ok(await button("Save filtered repair plan").isEnabled());
  await button("Clear repair plan").click();
  assert.equal(await button("Save filtered repair plan").count(),0);
}
