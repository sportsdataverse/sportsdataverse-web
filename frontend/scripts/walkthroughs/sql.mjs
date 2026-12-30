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
  await main.getByText("Reset example").click();
  assert.equal(await main.getByRole("alert").count(), 0);
  assert.match(await text.inputValue(), /avgPoints/);
}
