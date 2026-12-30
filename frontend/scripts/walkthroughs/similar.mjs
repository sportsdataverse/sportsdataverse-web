import assert from "node:assert/strict";

export default async function similar(page, base) {
  await page.goto(base + "/data/similar", { waitUntil:"networkidle" });
  const main = page.locator("main");
  await main.getByLabel("Reference season").selectOption("2026");
  await main.getByLabel("Reference team").selectOption("MIA");
  await main.getByRole("combobox", { name: "Profile", exact: true }).selectOption("scoring");
  await main.getByRole("button", { name:"Find matches" }).press("Enter");
  await main.getByText(/29 matches in 2025/).waitFor();
  await main.getByRole("heading", { name:/Memphis Grizzlies/ }).waitFor();
  await main.getByText("Reverse this pair").click();
  await main.getByText(/13 matches in 2026/).waitFor();
  await main.getByText(/Distance 0.236/).waitFor();
  assert.equal(await main.locator("tbody tr").count(),16);
  const href = await main.getByText("Download 13 matches (CSV)").getAttribute("href");
  assert.match(href,/table.csv\?.*team=MEM.*compare=2026.*match=MIA/);
}
