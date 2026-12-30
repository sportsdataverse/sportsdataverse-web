import assert from "node:assert/strict";

export default async function series(page, base) {
  await page.goto(base + "/data/series", { waitUntil: "networkidle" });
  const main = page.locator("main");
  await main.getByLabel("First team designation").selectOption("Home");
  await main.getByLabel("Most recent meetings").selectOption("5");
  await main.getByRole("button", { name: "Show series" }).press("Enter");
  await main.getByText(/5 of 10 matching games/).waitFor();
  await main.getByRole("heading", { name: "BOS record · 2–3–0" }).waitFor();
  assert.equal(await main.locator("#results svg path").count(), 5);
  await main.getByRole("link", { name: "Swap teams" }).click();
  await main.getByRole("heading", { name: "NY record · 3–2–0" }).waitFor();
  const csv = await main.getByRole("link", { name: "Download games CSV" }).getAttribute("href");
  assert.match(csv, /team=NY&other=BOS.*side=Away&last=5/);
  await main.getByRole("link", { name: "All 19 meetings" }).click();
  await main.getByRole("heading", { name: "NY record · 8–11–0" }).waitFor();
}
