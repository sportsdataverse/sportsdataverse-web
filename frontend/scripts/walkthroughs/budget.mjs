import assert from "node:assert/strict";

export default async function budget(page, base) {
  await page.goto(base + "/data/budget", { waitUntil: "networkidle" });
  const main = page.locator("main");
  await main.getByLabel("Route page size").fill("5000");
  await main.getByLabel(/Retry allowance/).fill("10");
  await main.getByRole("button", { name: "Calculate budget" }).press("Enter");
  await page.waitForURL(/retries=10/);
  const free = main.getByRole("article").filter({ has: page.getByRole("heading", { name: /^Free/ }) });
  await free.getByText(/164 of 900 calls/).waitFor();
  await free.getByRole("link", { name: "Free row capacity" }).click();
  await free.getByText(/11 calls per run/).waitFor();
  const url = await main.getByText("Link to calculated budget").getAttribute("href");
  assert.match(url, /page=5000/);
  const csv = await main.getByText("Download job breakdown (CSV)").getAttribute("href");
  assert.match(decodeURIComponent(csv), /"job_monthly_calls"/);
  await main.getByText("Archive refresh", { exact: true }).click();
  await free.getByText(/Spread runs over minutes/).waitFor();
}
