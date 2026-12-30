import assert from "node:assert/strict";

export default async function relationships(page,base) {
  await page.goto(base + "/data/relationships", {waitUntil:"networkidle"});
  const main = page.locator("main");
  await main.getByLabel("Season ending").selectOption("2026");
  await main.getByLabel("X measure").selectOption("avgTurnovers");
  await main.getByRole("button", {name:"Plot teams"}).press("Enter");
  await main.getByText(/14 of 30 teams/).waitFor();
  await main.getByText("Include shorter samples").waitFor();
  await main.getByRole("link", {name:"MIA", exact:true}).click();
  await main.getByText(/Pearson r without MIA -0.050/).waitFor();
  await main.getByText("Swap axes").click();
  await page.waitForURL(/x=avgPoints&y=avgTurnovers/);
  assert.equal(await main.locator("tbody tr").count(),14);
  const href = await main.getByText(/Download 14 teams/).getAttribute("href");
  assert.match(href, /table.csv\?.*team=MIA/);
  assert.equal(await main.locator("svg path title").count(),14);
}
