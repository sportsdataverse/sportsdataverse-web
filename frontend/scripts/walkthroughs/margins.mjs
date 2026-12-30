import assert from "node:assert/strict";

export default async function margins(page, base) {
  await page.goto(base + "/data/margins", { waitUntil: "networkidle" });
  const main = page.locator("main");
  await main.getByRole("combobox", { name: "Designation", exact: true }).selectOption("Away");
  await main.getByLabel("Close through (points)").fill("3");
  await main.getByLabel("Wide from (points)").fill("12");
  await main.getByRole("button", { name: "Compare margins" }).press("Enter");
  await main.getByRole("heading", { name: "6 of 46 games within 3 points" }).waitFor();
  assert.equal(await main.locator("#bands svg path").count(), 3);
  await main.getByRole("link", { name: "Inspect wide finishes" }).click();
  await main.getByRole("heading", { name: "Wide finishes · 12+ points · 27 games" }).waitFor();
  assert.equal(await main.locator("#games ol li").count(), 27);
  const csv = await main.getByRole("link", { name: "Download selected games CSV" }).getAttribute("href");
  assert.match(csv, /side=Away&close=3&wide=12&band=Wide.*detail=games/);
  await main.getByText("Try different close-game thresholds").click();
  await main.getByRole("link", { name: "Within 20 points" }).click();
  await main.getByRole("heading", { name: "35 of 46 games within 20 points" }).waitFor();
  assert.equal(await main.getByLabel("Wide from (points)").inputValue(), "22");
}
