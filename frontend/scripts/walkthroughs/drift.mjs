import assert from "node:assert/strict";

export default async function drift(page, base) {
  await page.goto(base + "/data/drift", { waitUntil: "networkidle" });
  const main = page.locator("main");
  const button = name => main.getByRole("button", { name, exact: true });
  const choose = (name, value) => main.getByRole("combobox", { name, exact: true }).selectOption(value);
  await button("Try practice files").press("Enter");
  await main.getByText("6 of 7 fields flagged").waitFor();
  await main.getByLabel("Ignore case when matching headers").check();
  await choose("Missing values", "NA");
  await main.getByText("5 of 6 fields flagged").waitFor();
  await choose("Check", "Missing");
  await main.getByText("Fields 1–1 of 1").waitFor();
  await main.getByText("Inspect team", { exact: true }).click();
  await main.getByText(/1 missing of 3/).waitFor();
  await choose("Flag missing rate increases above", "50");
  await choose("Check", "Missing");
  assert.ok(await button("Save filtered report (CSV)").isDisabled());
  await choose("Check", "Key lost");
  await main.getByText("Inspect id", { exact: true }).waitFor();
  await button("Clear files").click();
  assert.equal(await main.getByRole("heading", { name: "Field review" }).count(), 0);
}
