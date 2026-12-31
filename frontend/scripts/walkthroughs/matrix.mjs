import assert from "node:assert/strict";

export default async function matrix(page, base) {
  await page.goto(base + "/data/matrix", { waitUntil: "networkidle" });
  const main = page.locator("main");
  const select = (name, value) => main.getByRole("combobox", { name, exact: true }).selectOption(value);
  await select("Games", "Home");
  await select("Minimum meetings", "2");
  await select("Cell value", "Mean margin");
  await main.getByRole("button", { name: "Compare matchups" }).press("Enter");
  await main.getByText(/Mean margin \+11\.4/).waitFor();
  await main.locator("#results summary").click();
  assert.equal(await main.locator("#results svg path").count(), 5);
  await main.getByRole("link", { name: "Reverse perspective" }).click();
  await main.getByRole("heading", { name: "New York Knicks vs Boston Celtics" }).waitFor();
  await main.getByText(/Mean margin -11\.4/).waitFor();
  assert.equal(await main.locator("#grid tbody tr").count(), 30);
  await main.getByRole("link", { name: /ATL vs BOS/ }).click();
  await main.getByRole("heading", { name: "Atlanta Hawks vs Boston Celtics" }).waitFor();
}
