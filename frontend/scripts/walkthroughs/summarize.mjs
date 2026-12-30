import assert from "node:assert/strict";

export default async function summarize(page, base) {
  await page.goto(base + "/data/summarize", { waitUntil: "networkidle" });
  const main = page.locator("main");
  await main.getByRole("button", { name: "Try practice scores" }).press("Enter");
  const results = main.getByRole("region", { name: "Grouped results" });
  await results.getByText("96", { exact: true }).waitFor();
  await main.getByRole("combobox", { name: "Measure", exact: true }).selectOption("Median");
  await main.getByLabel(/Skip identical/).check();
  await results.getByText("93", { exact: true }).waitFor();
  await main.getByLabel("Split by").selectOption({ label: "venue" });
  await main.getByLabel("Null marker").selectOption("NA");
  await main.getByText(/Groups 1–6 of 6/).waitFor();
  await main.getByLabel("Minimum numeric rows").selectOption("2");
  await main.getByText(/Groups 1–1 of 1/).waitFor();
  assert.match(await results.innerText(), /99/);
  await main.getByRole("button", { name: "Save groups (CSV)" }).click();
}
