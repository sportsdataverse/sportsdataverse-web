import assert from "node:assert/strict";

export default async function joins(page, base) {
  await page.goto(base + "/data/joins", { waitUntil: "networkidle" });
  const main = page.locator("main");
  await main.getByRole("button", { name: "Try practice files" }).press("Enter");
  await main.getByText("9 output rows · Left join").waitFor();
  await main.getByText(/The right keys must be unique/).waitFor();
  await main.getByRole("combobox", { name: "Relationship", exact: true }).selectOption("Many to many");
  await main.getByText("Keys 1–1 of 1").waitFor();
  const reveal = main.getByRole("checkbox", { name: /Show key text/ });
  await reveal.check();
  await main.getByText('"A"', { exact: true }).waitFor();
  await main.getByRole("checkbox", { name: /Match a second field/ }).check();
  await main.getByText("7 output rows · Left join").waitFor();
  assert.equal(await reveal.isChecked(), false);
  await main.getByText(/Within the selected relationship/).waitFor();
  await main.getByRole("combobox", { name: "Treat as null" }).selectOption("NA");
  await main.getByRole("combobox", { name: "Join type" }).selectOption("Full");
  await main.getByText("10 output rows · Full join").waitFor();
  await main.getByLabel("Row budget").fill("9");
  await main.getByText(/exceeds your row budget/).waitFor();
  await main.getByRole("button", { name: "Clear files" }).click();
  assert.equal(await main.getByRole("heading", { name: "Estimate output" }).count(), 0);
}
