import assert from "node:assert/strict";

export default async function contract(page, base) {
  await page.goto(base + "/data/guide#contract", { waitUntil: "networkidle" });
  const scope = page.getByRole("region", { name: "Read the API contract" });
  const choose = value => scope.getByLabel("Contract operation").selectOption(value);
  await scope.getByText("Response shape", { exact: true }).press("Enter");
  await scope.getByText("data[] · selected nullable fields").press("Enter");
  await scope.getByText("game_date · date", { exact: true }).waitFor();
  await choose("mbb-export");
  await scope.getByLabel("Example season").fill("");
  await scope.getByText("Enter a season", { exact: false }).waitFor();
  assert.equal(await scope.locator("code").count(), 0);
  await scope.getByLabel("Example season").fill("2024");
  await scope.getByLabel("Download format").selectOption("csv");
  await scope.getByText("GET /v1/export/mbb/schedule?season=2024&format=csv").waitFor();
  await choose("wnba-plays");
  await scope.getByLabel("Check a parameter name").fill("ft_trip_id");
  await scope.getByText("Listed for this operation.").waitFor();
  await scope.getByLabel("Contract edition").selectOption("c190887");
  await scope.getByText("Absent from this operation", { exact: false }).waitFor();
  const pinned = await scope.getByRole("link", { name: "Link to this edition and operation" }).getAttribute("href");
  assert.equal(pinned, "/data/guide?edition=c190887&operation=wnba-plays#contract");
  await page.goto(base + pinned, { waitUntil: "networkidle" });
  assert.equal(await scope.getByLabel("Contract edition").inputValue(), "c190887");
  assert.equal(await scope.getByLabel("Contract operation").inputValue(), "wnba-plays");
  await choose("wnba-frozen");
  await scope.getByRole("link", { name: "advanced totals" }).click();
  await scope.getByText("GET /v1/wnba_stats/player_stats_advanced?season=2025&limit=3").waitFor();
}
