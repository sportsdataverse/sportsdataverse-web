import assert from "node:assert/strict";

export default async function form(page, base) {
  await page.goto(base + "/data/form", { waitUntil: "networkidle" });
  const main = page.locator("main");
  const choose = (name, value) => main.getByRole("combobox", { name, exact: true }).selectOption(value);
  await choose("Games per window", "5");
  await choose("Designation", "Away");
  await choose("Measure", "Scored");
  await main.getByLabel("Through date").fill("2025-03-14");
  await main.getByRole("button", { name: "Show form" }).press("Enter");
  await main.getByText(/^28 windows from 32 matching games/).waitFor();
  await main.getByRole("heading", { name: "Scored · 107.60" }).waitFor();
  assert.equal(await main.locator("#results svg path").count(), 12);
  await main.getByRole("link", { name: "Prior block", exact: true }).click();
  await main.getByRole("heading", { name: "Scored · 120.20" }).waitFor();
  await main.getByRole("link", { name: "Highest · 124.20" }).click();
  await main.getByRole("heading", { name: "Scored · 124.20" }).waitFor();
  const url = await main.getByRole("link", { name: "Download selected games CSV" }).getAttribute("href");
  const params = new URL(url, base).searchParams;
  assert.equal(params.get("detail"), "games");
  assert.equal(params.get("end"), "3c0316fcdddd9bb5");
  assert.equal(await main.locator('a[href^="/data/lookup?record="]').count(), 5);
  await main.getByRole("link", { name: "First", exact: true }).click();
  await main.getByText(/^2024-10-24 to 2024-11-02/).waitFor();
  assert.equal(await main.locator("#results svg path").count(), 1);
}
