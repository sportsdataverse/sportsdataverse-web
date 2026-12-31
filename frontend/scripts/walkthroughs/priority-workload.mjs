import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export default async function run(page, base) {
  await page.goto(base + "/data/workload", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Compare starts" }).press("Enter");
  const area = page.getByRole("region", { name: "Minute by minute" });
  await area.getByText(/184 current → 0 suggested/).waitFor();
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    area.getByText("Download matching minutes (CSV)").click(),
  ]);
  const lines = (await readFile(await file.path(), "utf8")).trim().split(/\r?\n/);
  assert.equal(lines.length, 3);
  assert.match(lines[1], /"09:00","30","1","Job A \(18\) \+ Job B \(16\)","34","4"/);
  await area.getByLabel("Review date").selectOption("2027-03-06");
  await area.getByText(/No matching minutes/).waitFor();
  await area.getByLabel("Minutes in either schedule").selectOption("Multiple jobs");
  await area.getByText(/09:00 · 28 → 0 calls/).waitFor();
}
