import assert from "node:assert/strict";

export default async function lookup(page, base) {
  const main = page.locator("main");
  const results = main.locator("#results");
  const record = main.locator("#record");
  const team = "Oklahoma City Thunder";
  const opponent = "Indiana Pacers";
  await page.goto(base + "/data/lookup", { waitUntil: "networkidle", timeout: 90000 });
  await main.getByLabel("Team", { exact: true }).fill(team);
  await main.getByLabel("Exact team").check();
  await main.getByLabel("Opponent (games only)").selectOption(opponent);
  await main.getByRole("combobox", { name: "Season" }).selectOption("2025");
  await main.getByLabel("Date order").selectOption("oldest");
  await main.getByRole("button", { name: "Search", exact: true }).press("Enter");
  await results.getByText(/Wins 6 · Losses 3/).waitFor();
  assert.match(await results.innerText(), /Points for 1,017 · Against 971/);
  assert.match(await results.innerText(), /Net points \+46 · Per game 113.0 for, 107.9 against · Average margin \+5.1/);
  const first = results.locator("li a").first();
  assert.match(await first.innerText(), /2024-12-26/);
  await first.click();
  await record.waitFor();
  for (const [label, path] of [["View catalog", "catalog"], ["Verify release", "quality"]]) {
    const href = await record.getByRole("link", { name: label }).getAttribute("href");
    assert.equal(href, "/data/" + path + "?dataset=nba-schedule&season=2025");
  }
  await record.getByRole("link", { name: team + " schedule" }).click();
  await results.getByRole("link", { name: "Next", exact: true }).click();
  await page.waitForURL(url => url.searchParams.get("page") === "2");
  await results.getByRole("link", { name: "Previous" }).waitFor();
  await first.click();
  await record.getByRole("link", { name: "Back to results" }).click();
  await record.waitFor({ state: "detached" });
  const query = new URL(page.url()).searchParams;
  assert.equal(query.get("page"), "2");
  assert.equal(query.get("team"), team);
  assert.equal(query.get("season"), "2025");
  assert.equal(query.get("exact"), "1");
  assert.equal(query.has("record"), false);
  assert.equal(query.has("opponent"), false);
  const link = label => results.getByRole("link", { name: label }).getAttribute("href");
  assert.match(await link("Link to these results"), /page=2#results$/);
  assert.doesNotMatch(await link("2024"), /page=|record=/);
  assert.doesNotMatch(await link(/Download .*games \(CSV\)/), /page=|record=/);
  await main.getByText("Game filters", { exact: true }).click();
  await main.getByLabel("Opponent (games only)").selectOption(opponent);
  await main.getByRole("combobox", { name: "Designation" }).selectOption("Home");
  await main.getByLabel("Team result").selectOption("Loss");
  await main.getByLabel("Margin of 3 points or fewer").check();
  await main.getByRole("button", { name: "Search", exact: true }).click();
  await results.getByText("1 record", { exact: true }).waitFor();
  assert.match(await first.innerText(), /2025-06-05/);
  const csv = await link("Download 1 game (CSV)");
  assert.match(csv, /side=Home&result=Loss&close=1/);
}
