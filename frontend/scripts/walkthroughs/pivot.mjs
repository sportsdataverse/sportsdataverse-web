import assert from "node:assert/strict";

export default async function pivot(page, base) {
  await page.goto(base + "/data/pivot", { waitUntil: "networkidle" });
  const main = page.locator("main");
  const button = name => main.getByRole("button", { name, exact: true });
  const select = (name, value) => main.getByRole("combobox", { name, exact: true }).selectOption(value);
  await button("Try practice scores").press("Enter");
  await select("Calculation", "Mean");
  await select("Missing values", "NA");
  await main.getByRole("checkbox", { name: /Block download/ }).check();
  await button("Build pivot").click();
  await main.getByText(/Repeated pairs found/).waitFor();
  assert.equal(await button("Save pivot CSV").count(), 0);
  await main.getByRole("checkbox", { name: /Block download/ }).uncheck();
  await main.getByRole("checkbox", { name: /Remove exact/ }).check();
  await button("Build pivot").click();
  await main.getByText(/5 records used/).waitFor();
  await main.getByRole("checkbox", { name: /Show labels/ }).check();
  await main.getByText("93", { exact: true }).waitFor();
  await button("Swap axes").click();
  assert.equal(await button("Save pivot CSV").count(), 0);
  await button("Build pivot").click();
  await main.getByText(/Rows 1–2 of 2/).waitFor();
  await button("Save pivot CSV").waitFor();
  await button("Clear data").click();
  assert.equal(await button("Build pivot").count(), 0);
}
