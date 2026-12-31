import assert from "node:assert/strict";

export default async function review(page,base) {
  await page.goto(base+"/data/merge",{waitUntil:"networkidle"});
  const main = page.locator("main");
  await main.getByRole("button",{name:"Try practice files"}).click();
  await main.getByLabel("Expected relationship").selectOption("Allow repeats");
  await main.getByLabel("Join type").selectOption("Full");
  await main.getByRole("button",{name:"Build preview"}).click();
  const region = main.getByRole("region",{name:"Source audit"});
  await region.getByLabel("Trace input").selectOption("right");
  await region.getByLabel("Source status").selectOption("Unmatched");
  await region.getByText("Row 4 · Unmatched").waitFor();
  assert.ok(await region.getByRole("button",{name:"Save source audit (CSV)"}).isEnabled());
}
