import assert from "node:assert/strict";

export default async function run(page, base) {
  await page.goto(base + "/data/tools", { waitUntil: "networkidle" });
  const size = page.viewportSize();
  await page.getByText("Prepare a project handoff", { exact: true }).click();
  await page.getByLabel(/Public only · omit/).uncheck();
  await page.getByRole("button", { name: "Create transfer file" }).press("Enter");
  const href = await page.getByText("Download project handoff").getAttribute("href");
  const buffer = Buffer.from(decodeURIComponent(href.split(",")[1]));
  await page.getByText("Restore a project handoff", { exact: true }).click();
  const restore = page.getByRole("button", { name: "Restore selected projects" });
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 810 });
    await page.getByLabel("Handoff, library or toolkit file").setInputFiles({
      name: "transfer.json", mimeType: "application/json", buffer,
    });
    await page.getByText(/2 selected · 2 missing files/).waitFor();
    assert.ok(await restore.isDisabled());
    await page.getByLabel("Restore Season guide").selectOption("Skip");
    for (const id of ["input-1", "input-2"]) {
      await page.getByLabel(id + " · File review").setInputFiles({
        name: id + ".csv", mimeType: "text/csv", buffer: Buffer.from("id,score\n1,5"),
      });
    }
    await restore.click();
    const url = await page.getByText("Download restore report with project names").getAttribute("href");
    const report = JSON.parse(decodeURIComponent(url.split(",")[1]));
    assert.deepEqual(report.skipped, ["Season guide"]);
    assert.equal(report.restored.length, 1);
    await page.getByRole("button", { name: "Verify saved steps" }).click();
    await page.getByText(/Saved projects match the restored/).waitFor();
    await page.getByRole("button", { name: "Undo last handoff" }).click();
    await page.getByText(/Undid the last handoff/).waitFor();
  }
  if (size) await page.setViewportSize(size);
}
