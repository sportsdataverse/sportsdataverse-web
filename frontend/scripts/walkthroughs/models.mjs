import assert from "node:assert/strict";

export default async function models(page, base) {
  await page.goto(base + "/data/models", { waitUntil: "networkidle" });
  const main = page.locator("main");
  await main.getByRole("link", { name: "Compare recipes" }).press("Enter");
  await page.waitForURL(url => url.hash === "#validation");
  const table = main.getByRole("table", { name: /Field goal scores/ });
  assert.equal(await table.getByRole("rowheader").count(), 6);
  assert.deepEqual(await table.getByRole("row", { name: /Gap/ }).getByRole("cell").allTextContents(),
    ["-0.0117", "-0.0258"]);
  const link = name => main.getByRole("link", { name, exact: true });
  async function download(name) {
    const target = link(name);
    assert.ok(await target.getAttribute("download"));
    const href = await target.getAttribute("href");
    assert.match(href, /^data:/);
    return decodeURIComponent(href.slice(href.indexOf(",") + 1));
  }
  const scores = JSON.parse(await download("Download scorecard JSON"));
  assert.equal(scores.report, await link("Download source report").getAttribute("href"));
  assert.equal(await download("Download report checksum"), scores.reportSha256 + "  fg_model.refit_checks.json\n");
  const python = main.getByLabel("Reproduce field goal scores");
  assert.ok((await python.inputValue()).includes(scores.reportSha256));
  await main.getByRole("button", { name: "Copy Python" }).press("Enter");
  await main.getByText(/Python copied\.|Select and copy the code manually\./).waitFor();
}
