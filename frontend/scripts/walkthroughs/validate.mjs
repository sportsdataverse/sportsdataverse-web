import assert from "node:assert/strict";

export default async function validate(page, base) {
  await page.goto(base + "/data/validate", { waitUntil: "networkidle" });
  const main = page.locator("main");
  await main.getByRole("button", { name: "Try practice scores" }).press("Enter");
  const check = main.getByRole("combobox", { name: "Check", exact: true });
  const add = main.getByRole("button", { name: "Add rule" });
  await check.selectOption("Unique");
  await add.click();
  await main.getByText(/3 rows passed · 2 flagged/).waitFor();
  await main.getByRole("combobox", { name: "Field", exact: true }).selectOption("date");
  await check.selectOption("Date");
  await add.click();
  await main.getByRole("combobox", { name: "Failed rule" }).selectOption("2");
  await main.getByText("Rows 1–1 of 1").waitFor();
  assert.doesNotMatch(await main.innerText(), /2025-02-29/);
  await main.getByRole("checkbox", { name: /Show the selected/ }).check();
  await main.getByText(/2025-02-29/).waitFor();
  await main.getByRole("button", { name: "Remove R2" }).click();
  await main.getByText("Rows 1–2 of 2").waitFor();
  assert.equal(await main.getByRole("button", { name: "Save rules (JSON)" }).count(), 1);
  await main.getByRole("button", { name: "Clear data" }).click();
  assert.equal(await main.getByRole("heading", { name: "Check results" }).count(), 0);
}
