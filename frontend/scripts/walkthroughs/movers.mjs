import assert from "node:assert/strict";

export default async function movers(page, base) {
  await page.goto(base + "/data/movers", {waitUntil:"networkidle"});
  const main = page.locator("main");
  await main.getByLabel("Seasons ending").selectOption("2026");
  await main.getByRole("combobox", { name: "Measure", exact: true }).selectOption("avgTurnovers");
  await main.getByLabel("Rank by").selectOption("places");
  await main.getByRole("button", {name:"Compare seasons"}).press("Enter");
  await main.getByText(/14 of 30 teams/).waitFor();
  await main.getByRole("link", {name:"MIA", exact:true}).click();
  await main.getByText(/Team rank 2 → 1/).waitFor();
  await main.getByText("Reverse order").click();
  await page.waitForURL(/order=low/);
  assert.equal(await main.locator("tbody tr").count(),14);
  const href = await main.getByText(/Download 14 teams/).getAttribute("href");
  assert.match(href, /table.csv\?.*team=MIA.*by=places.*order=low/);
}
