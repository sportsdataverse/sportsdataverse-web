import assert from "node:assert/strict";

export default async function weights(page, base) {
  await page.goto(base + "/data/weights", {waitUntil:"networkidle"});
  const main = page.locator("main");
  await main.getByText(/Rank 6 · 69.40/).waitFor();
  await main.getByText("Ball control", {exact:true}).click();
  await page.waitForURL(/avgAssists=2&avgTurnovers=-3/);
  await main.getByLabel("Season ending").selectOption("2026");
  await main.getByLabel("Focus team").selectOption("MIA");
  await main.getByRole("combobox", { name: "Points per game", exact: true }).selectOption("3");
  await main.getByRole("combobox", { name: "Assists per game", exact: true }).selectOption("0");
  await main.getByRole("combobox", { name: "Turnovers per game", exact: true }).selectOption("-2");
  await main.getByRole("button", {name:"Calculate scores"}).press("Enter");
  await main.getByText(/Rank 1 · 100.00/).waitFor();
  assert.equal(await main.locator("tbody tr").count(),14);
  const href = await main.getByText("Download 14 teams (CSV)").getAttribute("href");
  assert.match(href,/table.csv\?.*team=MIA.*avgPoints=3&avgTurnovers=-2/);
  await main.getByText("Apply equal weights").click();
  await page.waitForURL(/avgPoints=1&avgTurnovers=-1/);
  await main.getByText(/2 weight units/).waitFor();
}
