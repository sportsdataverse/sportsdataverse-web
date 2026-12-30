import assert from "node:assert/strict";

// Open the verified preset without requiring external DuckDB assets during CI.
export default async function recipes(page, base) {
  await page.goto(base + "/data/recipes", { waitUntil: "networkidle" });
  const main = page.locator("main");
  const link = name => main.getByRole("link", { name, exact: true });
  const query = main.getByRole("textbox", { name: "Recipe query" });
  assert.match(await query.inputValue(), /effective_fg_pct/);
  await main.getByRole("combobox", { name: "Recipe" }).selectOption("events");
  await main.getByRole("combobox", { name: "Season file" }).selectOption("2026.parquet");
  await main.getByRole("button", { name: "Load recipe" }).press("Enter");
  await page.waitForURL(url => url.hash === "#lesson" && url.searchParams.get("example") === "events",
    { waitUntil: "networkidle" });
  await main.getByRole("note").filter({ hasText: /4–82/ }).waitFor();
  const sql = await query.inputValue();
  assert.match(sql, /events_per_game/);
  await main.getByText("Check the expected result").click();
  const answer = await link("Download answers (CSV)").getAttribute("href");
  assert.equal(answer, "/data/recipes/answers.csv?file=2026.parquet&example=events");
  const worksheet = decodeURIComponent(await link("Save worksheet (Markdown)").getAttribute("href"));
  assert.ok(worksheet.includes(sql) && worksheet.includes(answer));
  await link("Open in SQL Explorer").click();
  await page.waitForURL(url => url.pathname === "/data/sql", { waitUntil: "networkidle" });
  assert.equal(await main.getByRole("textbox", { name: "SQL", exact: true }).inputValue(), sql);
  assert.equal(await main.getByLabel("NBA team season stats").inputValue(), "2026.parquet");
  await link("Explain this recipe").click();
  await query.waitFor();
  assert.equal(await query.inputValue(), sql);
}
