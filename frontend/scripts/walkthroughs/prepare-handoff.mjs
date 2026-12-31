import assert from "node:assert/strict";

export default async function prepareHandoff(page, base) {
  await page.goto(base + "/data/tools", { waitUntil: "networkidle" });
  await page.getByText("Prepare a project handoff", { exact: true }).click();
  const publicOnly = page.getByLabel(/Public only · omit/);
  const create = page.getByRole("button", { name: "Create transfer file" });
  const link = page.getByRole("link", { name: "Download project handoff" });
  await publicOnly.uncheck();
  await page.getByLabel(/Recipient notes/).fill("Note to remove");
  await page.getByText(/Required files · 2/).waitFor();
  await create.press("Enter");
  assert.match(decodeURIComponent(await link.getAttribute("href")), /Note to remove/);
  await publicOnly.check();
  assert.equal(await link.count(), 0);
  await create.click();
  assert.doesNotMatch(decodeURIComponent(await link.getAttribute("href")), /Note to remove|File review/);
}
