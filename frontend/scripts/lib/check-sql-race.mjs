import assert from "node:assert/strict";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

// Delay the real worker on its first load so that the second API response
// commits first. Serve the bundled worker and WASM from the locked npm package.
export async function checkSqlRace(page, rows) {
  const started = Promise.withResolvers();
  const release = Promise.withResolvers();
  const context = page.context();
  const bundles = /^https:\/\/cdn\.jsdelivr\.net\/npm\/@duckdb\/duckdb-wasm@[^/]+\/dist\/(duckdb-browser-(eh|mvp)\.worker\.js|duckdb-(eh|mvp)\.wasm)$/;
  await context.route(bundles, async route => {
    const file = new URL(route.request().url()).pathname.split("/").pop();
    started.resolve();
    await release.promise;
    await route.fulfill({
      path: join("node_modules/@duckdb/duckdb-wasm/dist", file),
      headers: { "access-control-allow-origin": "*" },
      contentType: file.endsWith(".wasm") ? "application/wasm" : "text/javascript",
    });
  });
  // read_json_auto loads DuckDB's signed JSON extension for the selected build.
  await context.route(/^https:\/\/extensions\.duckdb\.org\/v[\d.]+\/wasm_(eh|mvp)\/json\.duckdb_extension\.wasm$/,
    route => route.continue());

  const runSql = page.getByRole("button", { name: "Run SQL", exact: true });
  const raw = page.getByRole("button", { name: "back to raw rows" });
  const editor = page.locator("textarea:visible");
  const grid = page.getByRole("grid");
  try {
    await page.getByRole("button", { name: "SQL on result" }).click();
    await editor.fill("SELECT pos_team FROM result ORDER BY pos_team DESC LIMIT 1");
    await runSql.click();
    await Promise.race([started.promise, delay(15000, null, { ref: false }).then(() => {
      throw new Error("DuckDB worker never requested");
    })]);
    await editor.press("Control+Enter");
    await page.locator('input[type="number"][max="10000"]').fill("1");
    await page.getByText("Run to apply your edits.", { exact: false }).waitFor();
    assert.equal(new URL(page.url()).searchParams.get("limit"), String(rows.length));
    assert.equal(await grid.locator("tbody tr[data-row]").count(), rows.length);
    const csv = url => url.pathname === "/api/platform/query/run" && url.searchParams.get("format") === "csv";
    await page.route(csv, route => route.abort(), { times: 1 });
    const request = page.waitForRequest(request => csv(new URL(request.url())));
    await page.getByRole("button", { name: "CSV", exact: true }).click();
    assert.equal(new URL((await request).url()).searchParams.get("limit"), String(rows.length));
    await page.getByText("CSV export failed").first().waitFor();
    await page.getByRole("button", { name: "Run", exact: true }).click();
    await page.waitForURL(url => url.searchParams.get("limit") === "1");
    await page.waitForFunction(() => document.querySelectorAll("tbody tr[data-row]").length === 1);
  } finally {
    release.resolve();
  }
  await page.getByRole("button", { name: "Run SQL", disabled: false }).waitFor();
  assert.equal(await raw.count(), 0, "stale SQL replaced the new raw result");
  assert.equal((await grid.locator('[data-cell="0-1"]').innerText()).trim(), rows[0].pos_team);
  // The same SQL must now run against the new one-row dataset.
  await editor.press("Control+Enter");
  await raw.waitFor();
  assert.equal((await grid.locator('[data-cell="0-0"]').innerText()).trim(), rows[0].pos_team);
  await raw.click();
}
