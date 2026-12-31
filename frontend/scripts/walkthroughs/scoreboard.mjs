import assert from "node:assert/strict";

export default async function scoreboard(page, base) {
  await page.goto(base + "/data/scoreboard", { waitUntil: "networkidle" });
  const main = page.locator("main");
  const choose = (name, value) => main.getByRole("combobox", { name, exact: true }).selectOption(value);
  const click = name => main.getByRole("link", { name, exact: true }).click();
  await main.getByText("Top score · Charlotte Hornets · 145").waitFor();
  await main.getByLabel("Game date", { exact: true }).fill("2026-02-15");
  await choose("Rank games by", "Highest total");
  await choose("Games", "Club games");
  await main.getByRole("button", { name: "Show scores" }).press("Enter");
  await main.getByRole("heading", { name: "2026-02-15 · 0 of 4 games · Club games" }).waitFor();
  await click("Show all games on this date");
  await main.getByText("Top score · Team Stripes · 48").waitFor();
  assert.equal(await main.locator("#results svg path").count(), 4);
  await click("Next game day");
  await main.getByRole("heading", { name: /^2026-02-19 ·/ }).waitFor();
  await click("Busiest day · 15 games");
  await main.getByRole("heading", { name: "2026-04-10 · 15 of 15 games · All games" }).waitFor();
  const href = await main.getByRole("link", { name: "Download season calendar CSV" }).getAttribute("href");
  assert.equal(new URL(href, base).searchParams.get("order"), "Highest total");
  assert.equal(await main.locator('a[href^="/data/lookup?record="]').count(), 15);
}
