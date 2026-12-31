import assert from "node:assert/strict";

export default async function upgrade(page, base) {
  await page.goto(base + "/data/calendar", { waitUntil: "networkidle" });
  const main = page.locator("main");
  await main.getByRole("combobox", { name: "Month", exact: true }).selectOption("2024-02");
  await main.getByRole("combobox", { name: "Team", exact: true }).selectOption("BOS");
  await main.getByRole("button", { name: "Show month" }).press("Enter");
  const region = main.getByRole("region", { name: "Team results" });
  await region.getByText("BOS by game").waitFor();
  assert.equal(await region.locator("ol li").count(), 10);
  assert.match(await region.getByText("Download team progress CSV").getAttribute("href"), /detail=ledger/);
  await region.getByRole("link", { name: /2024-02-09/ }).click();
  await main.locator("#day-2024-02-09").waitFor();
}
