import assert from "node:assert/strict";

export default async function review(page,base) {
  await page.goto(base+"/data/history",{waitUntil:"networkidle"});
  const main = page.locator("main");
  await main.getByRole("combobox",{name:"Checkpoints",exact:true}).selectOption("Month ends");
  await main.getByRole("combobox",{name:"Rank target",exact:true}).selectOption("2");
  await main.getByRole("button",{name:"Show history"}).click();
  const region = main.getByRole("region",{name:"Rank target history"});
  await region.getByText(/1 of 9 ranked checkpoints/).waitFor();
  await region.getByRole("link",{name:"Longest at target · 1"}).click();
  await region.getByText(/1 of 2 ranked checkpoints/).waitFor();
  const href = await region.getByRole("link",{name:"Download rank runs CSV"}).getAttribute("href");
  assert.match(href,/at=2024-11-30&detail=runs/);
}
