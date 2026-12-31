import assert from "node:assert/strict";

export default async function usageReplay(page, base) {
  await page.goto(base + "/data/workload", { waitUntil: "networkidle" });
  await page.getByText("Replay daily usage", { exact: true }).click();
  await page.getByRole("button", { name: "Normalize usage" }).press("Enter");
  await page.getByText(/1 partial · 1 missing/).waitFor();
  const link = page.getByText("Download masked daily totals (CSV)");
  assert.match(decodeURIComponent(await link.getAttribute("href")), /2026-01-05,.*missing,unknown/);
  await page.getByLabel("First day (UTC)").fill("2026-02-01");
  assert.equal(await link.count(), 0);
  await page.getByRole("button", { name: "Normalize usage" }).click();
  await page.getByText(/Use a billing window/).waitFor();
}
