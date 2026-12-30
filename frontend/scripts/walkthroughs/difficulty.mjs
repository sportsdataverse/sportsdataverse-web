import assert from "node:assert/strict";

export default async function difficulty(page, base) {
  await page.goto(base + "/data/difficulty", { waitUntil: "networkidle" });
  const main = page.locator("main");
  const choose = (name, value) => main.getByRole("combobox", { name, exact: true }).selectOption(value);
  await choose("Team", "MIA");
  await choose("Game sample", "Away");
  await choose("Last matching games", "20");
  await choose("Weighting", "Per opponent");
  await choose("Outside games required", "5");
  await choose("Rated games to rank", "5");
  await main.getByLabel("Through date").fill("2025-03-14");
  await main.getByRole("button", { name: "Rank schedules" }).press("Enter");
  await main.getByRole("heading", { name: "Miami Heat · 2025-03-14" }).waitFor();
  await main.locator("#results p").filter({ hasText: /^50\.22%$/ }).waitFor();
  assert.equal(await main.locator("#results svg path").count(), 8);
  const csv = await main.getByRole("link", { name: "Download games CSV" }).getAttribute("href");
  const params = new URL(csv, base).searchParams;
  assert.equal(params.get("detail"), "games");
  assert.equal(params.get("team"), "MIA");
  assert.equal(params.get("recent"), "20");
  const club = main.locator("#results details").filter({ hasText: "Inspect Cleveland Cavaliers" });
  await club.locator("summary").click();
  await club.getByText(/Cleveland Cavaliers · 63 outside games/).waitFor();
  assert.equal(await club.locator('a[href^="/data/lookup?record="]').count(), 1);
  await club.getByRole("link", { name: "Inspect Cleveland Cavaliers" }).click();
  await main.getByRole("heading", { name: "Cleveland Cavaliers · 2025-03-14" }).waitFor();
  await main.getByRole("link", { name: /#1 · BOS/ }).click();
  await main.getByRole("heading", { name: "Boston Celtics · 2025-03-14" }).waitFor();
}
