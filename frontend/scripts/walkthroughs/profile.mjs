import assert from "node:assert/strict";

export default async function profile(page, base) {
  await page.goto(base + "/data/profile", { waitUntil: "networkidle" });
  const main = page.locator("main");
  await main.getByRole("button", { name: "Try practice scores" }).press("Enter");
  await main.getByRole("combobox", { name: "Column", exact: true }).selectOption({ label: "score" });
  await main.getByRole("combobox", { name: "Treat as null" }).selectOption("NA");
  await main.getByText(/3 filled · 2 missing/).waitFor();
  assert.match(await main.innerText(), /Min 88 · Median 92 · Max 92/);
  const filter = main.getByRole("combobox", { name: "Row filter" });
  await filter.selectOption("Missing");
  await main.getByText("Rows 1–2 of 2").waitFor();
  await filter.selectOption("Duplicate rows");
  await main.getByText("Rows 1–1 of 1").waitFor();
  await main.getByRole("checkbox", { name: /Show values/ }).check();
  await main.getByRole("region", { name: "Source records" }).getByText(/92/).first().waitFor();
  await main.getByRole("button", { name: "Clear data" }).click();
  assert.equal(await main.getByRole("heading", { name: "Column profile" }).count(), 0);
}
