// Exercise the public release picker with an active search year and exact season.
export default async function catalogRelease(page, base) {
  await page.goto(base + "/data/catalog?dataset=nba-rosters&season=2025", { waitUntil: "networkidle" });
  const main = page.locator("main");
  const picker = name => main.getByRole("combobox", { name, exact: true });
  const sample = main.locator("#catalog-sample");
  const initial = sample.getByRole("region", { name: "Sample rows" });
  if (await initial.locator("tbody tr").count() !== 4 || await main.locator("article table").count() !== 1) {
    throw new Error("Expected four plain preview rows and no initial definition table");
  }
  const filters = main.getByRole("button", { name: /^Filters/ });
  if (await filters.isVisible()) await filters.click();
  await picker("Release season").selectOption("2025");
  if (await filters.isVisible()) {
    await filters.click();
    if (await filters.getAttribute("aria-expanded") !== "false" || await filters.innerText() !== "Filters (1)") {
      throw new Error("Collapsed filters must show the active season count");
    }
  }
  const search = main.getByRole("searchbox", { name: "Find a dataset" });
  await search.fill("NBA 2025 full_name");
  await picker("Season").selectOption("2026");
  await main.getByRole("link", { name: "Download 2026 CSV" }).waitFor();
  if (await search.inputValue() !== "NBA 2026 full_name") throw new Error("Outdated season in search");
  const coverage = main.getByRole("link", { name: "Field coverage by season" });
  if (await coverage.getAttribute("href") !== "/data/availability?dataset=nba-rosters&season=2026") {
    throw new Error("Coverage must follow the selected release");
  }
  await picker("Compare with").selectOption("2025");
  await main.getByText(/2026 vs 2025/).scrollIntoViewIfNeeded();
  await page.waitForTimeout(900);
  await main.getByRole("link", { name: "View sample" }).click();
  await main.locator("#catalog-sample:focus").waitFor({ timeout: 3000 });
  await sample.locator("table").waitFor();
  await sample.getByRole("button", { name: "Search and sort" }).click();
  await sample.getByRole("button", { name: "Show plain table" }).waitFor();
  await sample.locator("tbody tr").first().waitFor();
  await main.getByText(/^Field definitions/).click();
  await main.getByRole("region", { name: "Sample fields" }).waitFor();
  await main.getByText("Release details", { exact: true }).click();
  await main.getByRole("button", { name: "Copy SHA-256" }).scrollIntoViewIfNeeded();
  await page.waitForTimeout(900);
}
