import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export default async function buildRequest(page, base) {
  await page.goto(base + "/data/tutorial#builder", { waitUntil: "networkidle" });
  const area = page.locator("#builder");
  await area.getByLabel("Starting request").selectOption("next");
  const skip = area.getByLabel("Games to skip");
  await skip.fill("oops");
  await area.getByRole("alert").waitFor();
  assert.equal(await area.getByRole("link").count(), 0);
  await area.getByText("Reset parameters").press("Enter");
  assert.equal(await skip.inputValue(), "3");
  await area.getByLabel("Games per page").fill("7");
  const pending = page.waitForEvent("download");
  await area.getByText("Download all four examples").click();
  const bundle = JSON.parse(await readFile(await (await pending).path(), "utf8"));
  assert.match(bundle.url, /limit=7&offset=3$/);
  assert.equal(Object.keys(bundle.snippets).length, 4);
  for (const [name, code] of Object.entries(bundle.snippets)) {
    await area.getByLabel("Snippet language").selectOption(name);
    assert.equal(await area.getByLabel("Generated request").inputValue(), code);
    assert.ok(code.includes(bundle.url));
  }
}
