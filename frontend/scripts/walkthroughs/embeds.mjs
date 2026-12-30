import assert from "node:assert/strict";

export default async function embeds(page, base) {
  await page.goto(base + "/data/embeds", { waitUntil: "networkidle" });
  const main = page.locator("main");
  const nav = main.getByRole("navigation", { name: "Chart season" });
  for (const year of [2026, 2025, 2024]) {
    const id = "nba-rebounds-" + year + "-v1";
    await nav.getByRole("link", { name: String(year) }).press("Enter");
    await page.waitForURL(url => url.hash === "#" + id);
    const chart = main.getByRole("region", { name: year + " NBA team rebounds" });
    const href = name => chart.getByRole("link", { name }).getAttribute("href");
    const query = "?dataset=nba-team-stats&season=" + year;
    assert.equal(await href("SQL explorer"), "/data/sql?file=" + year + ".csv&example=rebounds");
    assert.equal(await href("Verify CSV"), "/data/quality" + query);
    assert.equal(await href("Season catalog"), "/data/catalog" + query);
    assert.ok((await chart.getByLabel("Embed HTML").inputValue()).includes("/data/embeds#" + id));
    await chart.getByText("Markdown", { exact: true }).click();
    assert.ok((await chart.getByLabel("Embed Markdown").inputValue()).includes("/api/public/charts/" + id));
    if (year === 2024) {
      await chart.getByText("Rankings and release details").click();
      assert.equal(await chart.getByText(/^Rank 3 ·/).count(), 2);
      await chart.getByText("Top five total · 18,787 rebounds").scrollIntoViewIfNeeded();
      const csv = decodeURIComponent(await href("Download chart CSV"));
      assert.ok(csv.includes('"2024","3","UTAH","3727"'));
    }
  }
}
