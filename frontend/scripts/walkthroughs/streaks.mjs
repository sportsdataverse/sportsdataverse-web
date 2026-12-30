import assert from "node:assert/strict";

export default async function streaks(page, base) {
  await page.goto(base + "/data/streaks", { waitUntil: "networkidle" });
  const main = page.locator("main");
  const choose = (name, value) => main.getByRole("combobox", { name, exact: true }).selectOption(value);
  const summary = main.getByRole("link", { name: "Download all matches CSV" });
  const href = await summary.getAttribute("href");
  await main.getByRole("link", { name: "Next", exact: true }).click();
  await page.waitForURL(url => url.searchParams.get("page") === "2");
  assert.equal(await summary.getAttribute("href"), href);
  await choose("Season ending", "2024");
  await choose("Team", "Detroit Pistons");
  await choose("Results", "Losses");
  await choose("Includes opponent", "Boston Celtics");
  await main.getByRole("button", { name: "Find streaks" }).press("Enter");
  await main.getByRole("link", { name: "Detroit Pistons · 28 losses" }).click();
  const run = main.locator("#run");
  await run.locator("summary").click();
  assert.equal(await run.locator("li").count(), 28);
  assert.match(await run.innerText(), /129–127 vs. Toronto Raptors/);
  const games = await run.getByRole("link", { name: "Download games CSV" }).getAttribute("href");
  assert.equal(new URL(games, base).searchParams.get("pick"), "Detroit Pistons 2023-10-30");
}
