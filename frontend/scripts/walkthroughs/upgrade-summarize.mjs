import assert from "node:assert/strict";

export default async function review(page, base) {
  await page.goto(base + "/data/summarize", {waitUntil:"networkidle"});
  const main = page.locator("main");
  await main.getByRole("button",{name:"Try practice scores"}).click();
  const region = main.getByRole("region",{name:"Group benchmarks"});
  await region.getByText(/7 numbers across 3 qualifying groups/).waitFor();
  await region.getByRole("button",{name:"Next mean"}).click();
  await region.getByText("Group #2 · Rank 2 by mean").waitFor();
  assert.ok(await region.getByRole("button",{name:"Save benchmarks by ID (CSV)"}).isEnabled());
}
