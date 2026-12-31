import assert from "node:assert/strict";

export default async function trips(page, base) {
  await page.goto(base + "/data/trips", { waitUntil: "networkidle" });
  const main = page.locator("main");
  const select = (name, value) => main.getByRole("combobox", { name, exact: true }).selectOption(value);
  await select("Designation", "Home");
  await select("Minimum games per run", "3");
  await select("Split after days off", "3");
  await select("Sort runs", "Longest");
  await main.getByRole("button", { name: "Show runs" }).press("Enter");
  await main.getByRole("heading", { name: "Boston Celtics · 4 runs · 18 games" }).waitFor();
  assert.equal(await main.locator("#results svg path").count(), 4);
  const first = main.locator("#results details").first();
  await first.locator("summary").click();
  await first.getByText(/13 calendar days · 7 opponents/).waitFor();
  assert.equal(await first.locator("li").count(), 7);
  const csv = await main.getByRole("link", { name: "Download games CSV" }).getAttribute("href");
  assert.match(csv, /side=Home&min=3&pause=3&order=Longest.*detail=games/);
  await main.getByRole("link", { name: "Include all runs" }).click();
  await main.getByRole("heading", { name: "Boston Celtics · 45 runs · 93 games" }).waitFor();
}
