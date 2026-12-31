import assert from "node:assert/strict";

export default async function run(page, base) {
  await page.goto(base + "/data/workload", { waitUntil: "networkidle" });
  await page.getByText("Schedule historical imports").press("Enter");
  const plan = page.getByRole("button", { name: "Plan imports" });
  await page.getByLabel("Failed chunk on A").fill("1");
  await plan.click();
  await page.getByText("Complete by 2027-01-04 08:14 UTC").waitFor();
  const sheet = page.getByText("Download all scheduled starts");
  assert.match(decodeURIComponent(await sheet.getAttribute("href")), /"2027-01-01T08:00","2027-01-01T08:05","Failed"/);
  await page.getByLabel("Weekdays only").uncheck();
  assert.equal(await sheet.count(), 0);
  await plan.click();
  await page.getByText("Complete by 2027-01-02 08:14 UTC").waitFor();
}
