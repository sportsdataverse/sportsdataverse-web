import assert from "node:assert/strict";

export default async function benchmarks(page, base) {
  await page.goto(base + "/data/benchmarks", {waitUntil:"networkidle"});
  const main = page.locator("main");
  await main.getByLabel("Season ending").selectOption("2026");
  await main.getByLabel("Measure").selectOption("avgRebounds");
  await main.getByRole("button", {name:"Update rankings"}).press("Enter");
  await main.getByText(/14 of 30 teams/).waitFor();
  await main.getByText("Include shorter samples").click();
  await main.getByText(/30 of 30 teams/).waitFor();
  await main.getByText(/over 7 games/).waitFor();
  assert.equal(await main.locator("tbody tr").count(), 30);
  await main.getByRole("link", {name:"MIA",exact:true}).click();
  await main.getByRole("heading", {name:"Miami Heat"}).waitFor();
  await main.getByText(/over 82 games/).waitFor();
  const href = await main.getByText(/Download 30 teams/).getAttribute("href");
  assert.match(href, /table.csv\?.*min=1.*team=MIA/);
}
