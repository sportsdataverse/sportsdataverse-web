import assert from "node:assert/strict";

export default async function standings(page, base) {
  await page.goto(base + "/data/standings", { waitUntil: "networkidle" });
  const main = page.locator("main");
  await main.getByLabel("Through date").fill("2024-12-25");
  await main.getByLabel("Focus team").selectOption("OKC");
  await main.getByRole("combobox", { name: "Games", exact: true }).selectOption("Away");
  await main.getByRole("button", { name: "Show standings" }).press("Enter");
  await main.getByRole("heading", { name: "Oklahoma City Thunder · #1" }).waitFor();
  assert.match(await main.locator("#results").innerText(), /11 wins · 3 losses/);
  const link = main.getByRole("link", { name: "Download standings CSV" });
  const query = new URL(await link.getAttribute("href"), base).searchParams;
  assert.equal(query.get("through"), "2024-12-25");
  assert.equal(query.get("sample"), "Away");
  await main.getByRole("link", { name: "Previous game day" }).click();
  await page.waitForURL(url => url.searchParams.get("through") === "2024-12-23");
  await main.getByRole("link", { name: "Opening day" }).click();
  await main.getByRole("heading", { name: "Oklahoma City Thunder · Unranked" }).waitFor();
  assert.equal(await main.locator("tbody tr").count(), 2);
}
