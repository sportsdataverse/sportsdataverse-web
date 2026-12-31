import assert from "node:assert/strict";

export default async function upgrade(page, base) {
  await page.goto(base + "/data/matrix", { waitUntil: "networkidle" });
  const main = page.locator("main");
  await main.getByRole("combobox", { name: "Games", exact: true }).selectOption("Home");
  await main.getByRole("combobox", { name: "Minimum meetings" }).selectOption("2");
  await main.getByRole("button", { name: "Compare matchups" }).press("Enter");
  const region = main.getByRole("region", { name: "Opponent influence" });
  const csv = region.getByText("Download opponent influence CSV");
  await page.waitForURL(/min=2/);
  assert.match(await csv.getAttribute("href"), /detail=influence/);
  const link = region.getByRole("link", { name: "Inspect NY meetings" });
  assert.match(await link.getAttribute("href"), /sample=Home/);
  await link.click();
  await main.getByText(/Mean margin \+11\.4/).waitFor();
}
