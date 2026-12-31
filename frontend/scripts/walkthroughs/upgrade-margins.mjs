import assert from "node:assert/strict";

export default async function upgrade(page, base) {
  await page.goto(base + "/data/margins", { waitUntil: "networkidle" });
  const main = page.locator("main");
  await main.getByRole("combobox", { name: "Designation", exact: true }).selectOption("Away");
  await main.getByLabel("Close through (points)").fill("3");
  await main.getByLabel("Wide from (points)").fill("12");
  await main.getByLabel("Hypothetical margin change").selectOption("-3");
  await main.getByRole("button", { name: "Compare margins" }).press("Enter");
  const region = main.getByRole("region", { name: "What if every margin changed?" });
  await region.getByText(/4 of 6 outcomes change/).waitFor();
  await region.getByText(/2 outside the original band/).waitFor();
  await region.locator("summary").click();
  assert.equal(await region.locator("li a").count(), 4);
  assert.match(await region.getByText("Download scenario CSV").getAttribute("href"), /shift=-3&detail=scenario/);
  await region.getByText("Try +3 instead").click();
  await region.getByText(/2 of 6 outcomes change/).waitFor();
  assert.equal(await main.getByLabel("Hypothetical margin change").inputValue(), "3");
}
