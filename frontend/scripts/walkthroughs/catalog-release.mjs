// Exercise the public release picker with an active search year and exact season.
export default async function catalogRelease(page, base) {
  await page.goto(base + "/data/catalog?dataset=nba-rosters&season=2025", { waitUntil: "networkidle" });
  const main = page.locator("main");
  const picker = name => main.getByRole("combobox", { name, exact: true });
  await picker("Release season").selectOption("2025");
  const search = main.getByRole("searchbox", { name: "Find a dataset" });
  await search.fill("NBA 2025 full_name");
  await picker("Season").selectOption("2026");
  await main.getByRole("link", { name: "Download 2026 CSV" }).waitFor();
  if (await search.inputValue() !== "NBA 2026 full_name") throw new Error("Outdated season in search");
  await picker("Compare with").selectOption("2025");
  await main.getByText(/2026 vs 2025/).scrollIntoViewIfNeeded();
  await page.waitForTimeout(900);
  await main.getByText("Release details", { exact: true }).click();
  await main.getByRole("button", { name: "Copy SHA-256" }).scrollIntoViewIfNeeded();
  await page.waitForTimeout(900);
}
