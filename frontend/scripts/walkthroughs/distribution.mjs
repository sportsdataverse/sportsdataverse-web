import assert from "node:assert/strict";

export default async function distribution(page, base) {
  await page.goto(base + "/data/distribution", { waitUntil: "networkidle" });
  const main = page.locator("main");
  const button = name => main.getByRole("button", { name, exact: true });
  const select = (name, value) => main.getByRole("combobox", { name, exact: true }).selectOption(value);
  await button("Try practice scores").press("Enter");
  await select("Missing values", "NA");
  await main.getByRole("checkbox", { name: /Remove exact/ }).check();
  await select("Requested bins", "5");
  await main.getByText(/8 numeric · 2 missing · 1 other · 1 repeat removed/).waitFor();
  await main.getByLabel("Percentile (0–100)").fill("50");
  await main.getByText("P50 · 14.5", { exact: true }).waitFor();
  await main.getByLabel("Reference score").fill("14");
  await main.getByText("2 below · 2 equal · 4 above").waitFor();
  await main.getByRole("checkbox", { name: /Plot cumulative/ }).check();
  assert.equal(await main.locator('svg[aria-label="Cumulative in source order"] path').count(), 5);
  await select("Review rows", "5");
  await main.getByText("Rows 1–1 of 1", { exact: true }).waitFor();
  await select("Review rows", "Excluded");
  await main.getByText("Rows 1–4 of 4", { exact: true }).waitFor();
  await select("Numeric field", "0");
  await main.getByText(/No numeric scores/).waitFor();
  assert.equal(await button("Save summary CSV").count(), 0);
  await button("Clear data").click();
}
