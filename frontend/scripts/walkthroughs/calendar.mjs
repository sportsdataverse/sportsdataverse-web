import assert from "node:assert/strict";

export default async function calendar(page, base) {
  await page.goto(base + "/data/calendar", { waitUntil: "networkidle" });
  const main = page.locator("main");
  const select = (name, value) => main.getByRole("combobox", { name, exact: true }).selectOption(value);
  await select("Month", "2024-02");
  await select("Team", "BOS");
  await select("Calendar measure", "Within 5");
  await main.getByRole("button", { name: "Show month" }).press("Enter");
  await main.getByRole("heading", { name: "February 2024 · BOS · 10 games" }).waitFor();
  assert.equal(await main.locator("#results svg path").count(), 29);
  await main.locator("#results summary").click();
  await main.getByRole("link", { name: "2024-02-09 · Within 5 1" }).click();
  const day = main.locator("#day-2024-02-09");
  assert.match(await day.getByRole("link", { name: "Scoreboard" }).getAttribute("href"), /date=2024-02-09/);
  await day.getByRole("link", { name: "Back to month" }).click();
  await main.getByRole("link", { name: "Next · March 2024" }).click();
  await main.getByRole("heading", { name: "March 2024 · BOS · 16 games" }).waitFor();
}
