import assert from "node:assert/strict";

export default async function capture(page, base) {
  await page.goto(base + "/data/quality?dataset=nba-schedule&season=2025", { waitUntil: "networkidle" });
  const main = page.locator("main");
  await main.getByRole("link", { name: "Prepare an issue" }).click();
  await main.getByLabel("away_score").check();
  await main.getByLabel("Observed result").fill("100");
  await main.getByLabel("Expected result").fill("Authorization: demo");
  const preview = main.getByRole("button", { name: "Preview issue" });
  await preview.press("Enter");
  await main.getByText(/Remove credentials/).waitFor();
  await main.getByLabel("Expected result").fill("101");
  await preview.click();
  const href = await main.getByRole("link", { name: "Save issue JSON" }).getAttribute("href");
  const saved = decodeURIComponent(href.split(",")[1]);
  assert.equal(await main.locator("pre").textContent(), saved);
  assert.equal(JSON.parse(saved).season, 2025);
  await main.getByLabel("Private file mode").check();
  assert.equal(await main.locator("pre").count(), 0);
  await preview.click();
  const draft = JSON.parse(await main.locator("pre").textContent());
  assert.equal(draft.expected, "[private]");
  assert.equal(draft.url, null);
}
