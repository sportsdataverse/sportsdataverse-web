import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export default async function run(page, base) {
  await page.goto(base + "/data/drift", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Try practice files" }).press("Enter");
  const area = page.getByRole("region", { name: "Review decisions" });
  await area.getByText("Start a review").click();
  const classify = area.getByLabel("New decision");
  const record = area.getByText("Record field decision");
  await classify.selectOption("Expected");
  await record.click();
  await area.getByRole("alert").waitFor();
  await area.getByLabel("Reason (required").fill("New key");
  await record.click();
  await area.getByText("1 reviewed · 5 open · 6 flagged").waitFor();
  const download = async name => {
    const [file] = await Promise.all([page.waitForEvent("download"), area.getByText(name).click()]);
    return readFile(await file.path(), "utf8");
  };
  assert.doesNotMatch(await download("Save field names and row counts (JSON)"), /001|Bay|New key/);
  await area.getByLabel("Include private decision history").check();
  const saved = await download("Save decision history (JSON)");
  await classify.selectOption("Suspicious");
  await record.click();
  await area.getByLabel("Compare with another decision history").setInputFiles({
    name: "history.json", mimeType: "application/json", buffer: Buffer.from(saved),
  });
  await area.getByText("1 conflicting decision · id").waitFor();
  await page.getByLabel("Ignore case when matching headers").check();
  await area.getByText("Start a review").waitFor();
  await page.getByRole("combobox", { name: "Missing values", exact: true }).selectOption("NA");
  assert.equal(await page.getByText(/fields flagged$/).count(), 1);
}
