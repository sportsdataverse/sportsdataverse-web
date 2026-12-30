import assert from "node:assert/strict";

export default async function guide(page, base) {
  await page.goto(base + "/data/guide", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Compare NBA teams", exact: true }).click();
  // Let fragment navigation finish focusing the heading before operating the form.
  await page.waitForURL(url => url.hash === "#compare", { waitUntil: "networkidle" });
  const region = page.getByRole("region", { name: "Compare two NBA teams" });
  const build = region.getByRole("button", { name: "Build checklist" });
  await region.getByRole("combobox", { name: "Team", exact: true }).selectOption("OKC");
  await region.getByLabel("Opponent").selectOption("IND");
  await region.getByLabel("Season ending").selectOption("2025");
  await build.press("Enter");
  await page.waitForURL(url => url.hash === "#matchup" && url.searchParams.get("team") === "OKC");
  await region.getByRole("heading", { name: "Oklahoma City Thunder vs. Indiana Pacers · 2025" }).waitFor();
  const link = name => region.getByRole("link", { name, exact: true });
  const games = new URL(await link("Head-to-head games").getAttribute("href"), base);
  assert.equal(games.searchParams.get("team"), "Oklahoma City Thunder");
  assert.equal(games.searchParams.get("opponent"), "Indiana Pacers");
  const notes = decodeURIComponent(await region.locator("a[download]").getAttribute("href"));
  assert.equal((notes.match(/SHA-256/g) ?? []).length, 2);
  assert.ok(notes.includes(await link("Points per game").getAttribute("href")));
  await link("Points per game").click();
  await page.waitForURL(url => url.pathname === "/data/sql" && url.searchParams.get("team") === "OKC");
  const query = await page.getByRole("textbox", { name: "SQL", exact: true }).inputValue();
  assert.match(query, /avgPoints/);
  assert.match(query, /'OKC'.*'IND'/);
}
