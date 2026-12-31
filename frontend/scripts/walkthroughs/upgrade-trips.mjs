import assert from "node:assert/strict";

export default async function upgrade(page, base) {
  await page.goto(base + "/data/trips", { waitUntil: "networkidle" });
  const main = page.locator("main");
  const select = (name, value) => main.getByRole("combobox", { name, exact: true }).selectOption(value);
  const go = () => main.getByRole("button", { name: "Show runs" }).press("Enter");
  const region = main.getByRole("region", { name: "Opener comparison" });
  await select("Compare opener with game", "7");
  await go();
  await region.getByText(/0 matched runs · 14 too short/).waitFor();
  assert.equal(await region.getByText("Download comparisons CSV").count(), 0);
  await select("Designation", "Home");
  await select("Minimum games per run", "3");
  await select("Split after days off", "3");
  await select("Compare opener with game", "3");
  await go();
  await region.getByText(/Game 3 · 4 matched runs/).waitFor();
  await region.locator("summary").click();
  assert.equal(await region.locator("li").count(), 4);
  assert.equal(await region.locator("li a").count(), 8);
  assert.match(await region.getByText("Download comparisons CSV").getAttribute("href"), /position=3&detail=pairs/);
}
