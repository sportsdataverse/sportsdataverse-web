import assert from "node:assert/strict";

export default async function rematches(page, base) {
  await page.goto(base + "/data/rematches", { waitUntil: "networkidle" });
  const main = page.locator("main");
  const select = (name, value) => main.getByRole("combobox", { name, exact: true }).selectOption(value);
  await select("Home or away designation", "Changed");
  await select("Previous outcome", "Loss");
  await select("Sort pairs", "Biggest gain");
  await main.getByRole("button", { name: "Compare rematches" }).press("Enter");
  await main.getByRole("heading", { name: "Boston Celtics · 12 of 64 rematches" }).waitFor();
  assert.equal(await main.locator("#results svg path").count(), 10);
  const first = main.locator("#pairs details").first();
  await first.locator("summary").click();
  await first.getByText(/Calendar days apart · 75/).waitFor();
  assert.equal(await first.locator("a[href*='/data/lookup']").count(), 2);
  await first.getByRole("link", { name: "Focus on GS" }).click();
  await main.getByRole("heading", { name: "Boston Celtics · 1 of 64 rematches" }).waitFor();
  const csv = await main.getByRole("link", { name: "Download opponents CSV" }).getAttribute("href");
  assert.match(csv, /opponent=GS.*prior=Loss&switch=Changed.*detail=opponents/);
  await main.getByRole("link", { name: "Include all opponents" }).click();
  await main.getByRole("heading", { name: "Boston Celtics · 12 of 64 rematches" }).waitFor();
}
