import assert from "node:assert/strict";

export default async function studyBrief(page, base) {
  await page.goto(base + "/data/research", { waitUntil: "networkidle" });
  await page.getByText("Prepare a reproducible brief", { exact: true }).click();
  const preview = page.getByRole("button", { name: "Preview brief" });
  await preview.press("Enter");
  const link = page.getByRole("link", { name: "Save replay manifest" });
  const uri = await link.getAttribute("href");
  assert.equal(JSON.parse(decodeURIComponent(uri.slice(uri.indexOf(",") + 1))).steps[1].rows, 2);
  await page.getByRole("button", { name: "Use checklist sources" }).click();
  assert.equal(await link.count(), 0);
  await preview.click();
  await page.getByText(/Enter a question of/).waitFor();
}
