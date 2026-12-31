import assert from "node:assert/strict";

export default async function filter(page, base) {
  await page.goto(base + "/data/filter", { waitUntil: "networkidle" });
  const main = page.locator("main");
  const button = name => main.getByRole("button", { name, exact: true });
  const select = (name, value) => main.getByRole("combobox", { name, exact: true }).selectOption(value);
  await button("Try practice scores").press("Enter");
  await select("Field 1", "2");
  await select("Match 1", "At least");
  await main.getByLabel("Value 1", { exact: true }).fill("95");
  await button("Add condition").click();
  await main.getByLabel("Value 2", { exact: true }).fill("North");
  await button("Apply filter").click();
  await main.getByText(/2 kept · 6 rejected/).waitFor();
  await button("Keep row 2").click();
  await main.getByText(/3 kept · 5 rejected/).waitFor();
  await select("Review rows", "Manual");
  await main.getByRole("checkbox", { name: /Show values/ }).check();
  await main.getByText(/South/).first().waitFor();
  await button("Undo change").click();
  await main.getByText(/No rows in this view/).waitFor();
  await select("Combine conditions", "Any");
  assert.equal(await button("Save decisions CSV").count(), 0);
  await button("Apply filter").press("Enter");
  await main.getByText(/5 kept · 3 rejected/).waitFor();
  await button("Clear data").click();
  assert.equal(await button("Apply filter").count(), 0);
}
