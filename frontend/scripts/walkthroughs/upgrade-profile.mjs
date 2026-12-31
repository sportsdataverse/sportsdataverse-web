import assert from "node:assert/strict";

export default async function upgrade(page, base) {
  await page.goto(base + "/data/profile", { waitUntil: "networkidle" });
  const main = page.locator("main");
  await main.getByRole("button", { name: "Try practice scores" }).press("Enter");
  await main.getByRole("combobox", { name: "Column", exact: true }).selectOption({ label: "score" });
  await main.getByRole("combobox", { name: "Treat as null" }).selectOption("NA");
  await main.getByLabel("Occurrences").selectOption("Repeated");
  await main.getByText("1 of 2 distinct values · 2 of 3 filled cells").waitFor();
  const region = main.getByRole("region", { name: "Value counts" });
  assert.match(await region.innerText(), /66.67%/);
  await main.getByLabel("Preview values in counts", { exact: false }).check();
  await region.getByText(/92/).first().waitFor();
  await main.getByLabel("Value type").selectOption("Text");
  assert.equal(await main.getByText("Save masked counts (CSV)").count(), 0);
}
