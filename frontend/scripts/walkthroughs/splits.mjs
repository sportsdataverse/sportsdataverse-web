import assert from "node:assert/strict";

export default async function splits(page, base) {
  await page.goto(base + "/data/splits", { waitUntil: "networkidle" });
  const main = page.locator("main");
  await main.getByLabel("Split date").fill("2025-03-14");
  await main.getByRole("combobox", { name: "Designation", exact: true }).selectOption("Away");
  await main.getByRole("combobox", { name: "Sample per period", exact: true }).selectOption("Nearest 5");
  await main.getByRole("button", { name: "Compare periods" }).press("Enter");
  await main.getByText(/^31 eligible before · 15 from/).waitFor();
  assert.match(await main.locator("#results").innerText(), /10 of 93 season games/);
  assert.equal(await main.locator("#results svg path").count(), 2);
  const games = main.getByRole("link", { name: "Download games CSV" });
  const query = new URL(await games.getAttribute("href"), base).searchParams;
  assert.equal(query.get("detail"), "games");
  assert.equal(query.get("window"), "Nearest 5");
  await main.getByRole("link", { name: "Split on 2025-02-26" }).click();
  await page.waitForURL(url => url.searchParams.get("pivot") === "2025-02-26");
  await main.getByRole("link", { name: "Use all matching games" }).click();
  await main.getByText(/^46 of 93 season games/).waitFor();
}
