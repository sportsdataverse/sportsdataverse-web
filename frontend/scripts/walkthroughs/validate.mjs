import assert from "node:assert/strict";

export default async function validate(page, base) {
  await page.goto(base + "/data/validate", { waitUntil: "networkidle" });
  const main = page.locator("main");
  await main.getByRole("button", { name: "Try practice scores" }).press("Enter");
  const check = main.getByRole("combobox", { name: "Check", exact: true });
  const add = main.getByRole("button", { name: "Add rule" });
  await check.selectOption("Unique");
  await add.click();
  await main.getByText(/3 rows passed · 2 flagged/).waitFor();
  await main.getByRole("combobox", { name: "Field", exact: true }).selectOption("date");
  await check.selectOption("Date");
  await add.click();
  await main.getByRole("combobox", { name: "Failed rule" }).selectOption("2");
  await main.getByText("Rows 1–1 of 1").waitFor();
  assert.doesNotMatch(await main.innerText(), /2025-02-29/);
  await main.getByRole("checkbox", { name: /Show the selected/ }).check();
  await main.getByText(/2025-02-29/).waitFor();
  await main.getByRole("button", { name: "Remove R2" }).click();
  await main.getByText("Rows 1–2 of 2").waitFor();
  assert.equal(await main.getByRole("button", { name: "Save rules (JSON)" }).count(), 1);
  await main.getByRole("button", { name: "Clear data" }).click();
  assert.equal(await main.getByRole("heading", { name: "Check results" }).count(), 0);
  await main.getByText("Reproduce an issue report").press("Enter");
  const report = main.getByLabel("Issue report (JSON)");
  const json = { version: 1, source: "local", season: 2026, fields: [], kind: "coverage",
    expected: "[private]", observed: "[private]", filters: [], sha256: null, url: null };
  await report.setInputFiles({ name: "issue.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(json)) });
  await main.getByLabel(/Equivalent CSV/).setInputFiles({ name: "scores.csv", mimeType: "text/csv", buffer: Buffer.from("score\n45\n55") });
  await main.getByLabel("Minimum rows").fill("3");
  await main.getByLabel("Maximum rows").fill("5");
  await main.getByText("Run comparison").click();
  await main.getByText(/Reproduced · Filtered row count/).waitFor();
  await main.getByLabel("Minimum rows").fill("1");
  assert.equal(await main.getByText(/Save findings only/).count(), 0);
  await main.getByText("Run comparison").click();
  await main.getByText(/No longer observed · Filtered row count/).waitFor();
  await main.getByText("Clear replay").click();
}
