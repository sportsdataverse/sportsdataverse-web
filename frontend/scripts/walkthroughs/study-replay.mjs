import assert from "node:assert/strict";

export default async function run(page, base) {
  await page.goto(base + "/data/tools", { waitUntil: "networkidle" });
  await page.getByText("Verify a study replay").click();
  await page.getByRole("button", { name: "Check manifest" }).press("Enter");
  await page.getByLabel("clean rows").fill("99");
  const source = page.getByLabel("Verify scores");
  for (const text of ["wrong", "abc"]) {
    await source.setInputFiles({ name: "sample.txt", mimeType: "text/plain", buffer: Buffer.from(text) });
    if (text !== "abc") await page.getByText(/Hash mismatch/).waitFor();
  }
  await page.getByText(/Sample scores · 2024.1 · Verified/).waitFor();
  assert.equal(await page.getByLabel("clean rows").inputValue(), "");
  for (const [tool, count] of [["clean", "3"], ["sum", "2"]]) {
    await page.getByLabel(tool + " revision").fill("1.0.0");
    await page.getByLabel(tool + " rows").fill(count);
  }
  await page.getByLabel(/points · 220/).fill("220");
  await page.getByText(/All checks match/).waitFor();
  await page.getByLabel("clean rows").fill("4");
  const href = await page.getByText("Download verification summary").getAttribute("href");
  const report = JSON.parse(decodeURIComponent(href.split(",")[1]));
  assert.equal(report.changed[0].name, "clean");
  assert.equal(report.unresolved.length, 2);
}
