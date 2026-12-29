// Inspect a measured gap, then check why another season cannot be compared.
export default async function availability(page, base) {
  await page.goto(base + "/data/availability?dataset=mbb-rosters&season=2025&field=full_name", { waitUntil: "networkidle" });
  const main = page.locator("main");
  const pick = (name, value) => main.getByRole("combobox", { name, exact: true }).selectOption(value);
  await pick("Coverage status", "Partial");
  await main.locator("table summary").click();
  await main.getByText(/15,221 of 15,223 rows populated/).scrollIntoViewIfNeeded();
  await page.waitForTimeout(900);
  await pick("Compare with", "2026");
  await main.getByText(/Comparison unavailable vs 2026/).scrollIntoViewIfNeeded();
  await page.waitForTimeout(900);
  await main.getByRole("button", { name: "Clear filters" }).click();
  await pick("Coverage status", "Unknown");
  await main.locator("table summary").first().click();
  await main.getByText("No public release for this season.").first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(900);
}
