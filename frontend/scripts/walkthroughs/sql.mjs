import assert from "node:assert/strict";

// Exercise the editor without relying on external WASM or release hosting.
export default async function sql(page, base) {
  await page.goto(base + "/data/sql", { waitUntil: "networkidle" });
  const main = page.locator("main");
  const file = main.getByLabel("NBA team season stats");
  const text = main.getByRole("textbox", { name: "SQL", exact: true });
  const share = main.getByRole("link", { name: "Link to this example" });
  await main.getByLabel("Example query").selectOption("scoring");
  await file.selectOption("2024.csv");
  assert.equal(await main.getByText("Verify CSV").getAttribute("href"),
    "/data/quality?dataset=nba-team-stats&season=2024");
  await share.click();
  await page.waitForURL(url => url.searchParams.get("example") === "scoring");
  assert.equal(await file.inputValue(), "2024.csv");
  assert.match(await text.inputValue(), /avgPoints/);
  await file.selectOption("2024.parquet");
  assert.equal(await main.getByText("Verify CSV").count(), 0);
  await text.fill("SELECT");
  assert.equal(await share.count(), 0);
  await main.getByText("Run locally", { exact: true }).click();
  await main.getByRole("alert").waitFor();
  await main.getByRole("button", { name: "Reset example", exact: true }).click();
  assert.equal(await main.getByRole("alert").count(), 0);
  assert.match(await text.inputValue(), /avgPoints/);

  const first = main.getByLabel("First team");
  const second = main.getByLabel("Second team");
  const measure = main.getByRole("combobox", { name: "Measure", exact: true });
  await main.getByLabel("Example query").selectOption("compare");
  await first.selectOption("GS");
  await second.selectOption("NY");
  await measure.selectOption("assists");
  assert.match(await text.inputValue(), /assistTurnoverRatio[\s\S]+IN \('GS', 'NY'\)/);
  assert.equal(await second.locator("option[value=GS]").isDisabled(), true);
  await share.click();
  await page.waitForURL(url => url.searchParams.get("team") === "GS");
  assert.equal(await file.inputValue(), "2024.parquet");
  assert.equal(await second.inputValue(), "NY");
  assert.equal(await measure.inputValue(), "assists");
  const games = main.getByRole("link", { name: "NY games · 2024" });
  const lookup = new URL(await games.getAttribute("href"), base);
  assert.equal(lookup.searchParams.get("team"), "New York Knicks");
  assert.equal(lookup.searchParams.get("exact"), "1");
  await text.fill("SELECT * FROM stats");
  assert.equal(await share.count(), 0);
  assert.equal(await games.count(), 0);
  assert.ok(await first.isDisabled());
  await main.getByRole("button", { name: "Reset example", exact: true }).click();
  assert.equal(await first.inputValue(), "GS");
  await file.selectOption("2026.csv");
  await main.getByText(/GS 82 · NY 14.*may not be comparable/).waitFor();
}
