import assert from "node:assert/strict";

export default async function reshape(page, base) {
  await page.goto(base + "/data/reshape", { waitUntil: "networkidle" });
  const main = page.locator("main");
  const button = name => main.getByRole("button", { name, exact: true });
  const select = (name, value) => main.getByRole("combobox", { name, exact: true }).selectOption(value);
  await button("Try practice scores").press("Enter");
  await select("team", "Keep");
  await select("Missing values", "NA");
  await main.getByRole("checkbox", { name: "Skip missing measures" }).check();
  await select("Row order", "1");
  await main.getByText("7 output rows × 5 columns").waitFor();
  await button("Build preview").click();
  await main.getByText(/Rows 1–7 of 7/).waitFor();
  assert.doesNotMatch(await main.innerText(), /North/);
  await select("Preview identifier", "1");
  await main.getByRole("checkbox", { name: /Show input values/ }).check();
  await main.getByText(/North/).first().waitFor();
  assert.equal(await button("Save long CSV").count(), 1);
  await main.getByLabel("Measure column name").fill("team");
  await main.getByText(/different name/).waitFor();
  assert.equal(await button("Save long CSV").count(), 0);
  await button("Clear data").click();
  assert.equal(await button("Build preview").count(), 0);
}
