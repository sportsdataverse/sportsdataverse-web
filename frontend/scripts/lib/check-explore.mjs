import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

// First two rows, projected to three columns, from the release CSVs on
// 2026-12-19. Replay only the file bytes. Use real DuckDB, Auth.js and Mongo.
const tag = "cfb_team_summaries_weekly";
const files = new Map([
  [`${tag}_2025.csv`, "team_id,pos_team,season\n113,Massachusetts,2025\n12,Arizona,2025\n"],
  [`${tag}_2026.csv`, "team_id,pos_team,season\n103,Boston College,2026\n113,Massachusetts,2026\n"],
]);

export async function checkExplore(page) {
  await page.context().route("**/api/platform/datasets/file?*", route => {
    const asset = new URL(route.request().url()).searchParams.get("asset");
    const body = files.get(asset);
    if (!body) return route.abort();
    return route.fulfill({ contentType: "text/csv", body });
  });
  // Hold one completed query response on the main thread. The same real
  // worker can then finish the new season's preview before the old run lands.
  await page.addInitScript(() => {
    window.Worker = class extends Worker {
      constructor(...args) {
        super(...args);
        this.addEventListener("message", event => {
          if (event.data?.type !== "QUERY_RESULT") return;
          window.queryResults = (window.queryResults ?? 0) + 1;
          if (!window.holdQuery) return;
          window.holdQuery = false;
          event.stopImmediatePropagation();
          window.releaseQuery = () => {
            this.dispatchEvent(new MessageEvent("message", { data: event.data }));
            // runQuery resolves after the connection closes. Wait for that
            // worker acknowledgement and a paint before inspecting the grid.
            this.addEventListener("message", () => {
              requestAnimationFrame(() => requestAnimationFrame(() => { window.finished = true; }));
            }, { once: true });
          };
        });
      }
    };
  });
  await page.route("**/api/platform/bookmarks", route => route.fulfill({ status: 401, json: { success: false } }), { times: 1 });
  await page.goto(`/platform/explore?tag=${tag}&season=2025&limit=2`);
  const first = page.locator("tbody tr[data-row]").first();
  await first.filter({ hasText: "Massachusetts" }).waitFor();
  await page.getByText(/Could not load saved queries.*Sign in again/).waitFor();
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await page.getByText(/Could not load saved queries/).waitFor({ state: "hidden" });
  page.once("dialog", dialog => dialog.accept("Saved 2025"));
  await page.getByRole("button", { name: "Save query", exact: true }).click();
  const saved = page.getByRole("button", { name: "Saved 2025", exact: true });
  await saved.waitFor();
  const run = page.getByRole("button", { name: "Run", exact: true });
  await checkAppliedPreview(page, run);
  await page.evaluate(() => { window.holdQuery = true; });
  await run.click();
  await page.waitForFunction(() => Boolean(window.releaseQuery));
  await page.getByRole("combobox", { name: "Season" }).selectOption("2026");
  await first.filter({ hasText: "Boston College" }).waitFor();
  await page.evaluate(() => window.releaseQuery());
  await page.waitForFunction(() => window.finished);
  assert.match(await first.innerText(), /Boston College/);
  await saved.click();
  await page.waitForURL(url => url.searchParams.get("season") === "2025");
  assert.match(await page.locator("textarea:visible").inputValue(), /cfb_team_summaries_weekly_2025\.csv/);
  assert.equal(await first.count(), 0, "saved SQL should wait for Run");
  assert.ok(await page.getByRole("button", { name: "Download CSV" }).isDisabled());
  await run.click();
  await first.filter({ hasText: "Massachusetts" }).waitFor();
  await checkDeletes(page, saved);

  // A failed save must still be visible after leaving its original file.
  const pending = Promise.withResolvers();
  await page.route("**/api/platform/bookmarks", async route => {
    if (route.request().method() !== "POST") return route.continue();
    await pending.promise;
    await route.abort();
  });
  try {
    page.once("dialog", dialog => dialog.accept("Interrupted save"));
    await Promise.all([
      page.waitForRequest(req => req.method() === "POST" && req.url().endsWith("/api/platform/bookmarks")),
      page.getByRole("button", { name: "Save query", exact: true }).click(),
    ]);
    await page.getByRole("combobox", { name: "Season" }).selectOption("2026");
    await first.filter({ hasText: "Boston College" }).waitFor();
  } finally {
    pending.resolve();
  }
  await page.getByText("Could not save “Interrupted save”").first().waitFor();
  assert.match(await first.innerText(), /Boston College/);
}

async function checkAppliedPreview(page, run) {
  const download = page.getByRole("button", { name: "Download CSV" });
  const draft = page.getByRole("button", { name: "Save draft" });
  const rows = page.locator("tbody tr[data-row]");
  async function csv() {
    const before = await page.evaluate(() => window.queryResults);
    const [file] = await Promise.all([page.waitForEvent("download"), download.click()]);
    assert.equal(await page.evaluate(() => window.queryResults), before, "CSV replayed a statement");
    return readFile(await file.path(), "utf8");
  }
  const original = files.get(`${tag}_2025.csv`);
  const limit = page.getByRole("spinbutton", { name: "Limit" });
  await limit.fill("1");
  await page.getByText(/Unapplied edits/).waitFor();
  assert.equal(await rows.count(), 2);
  assert.equal(new URL(page.url()).searchParams.get("limit"), "2");
  assert.equal(await csv(), original);
  page.once("dialog", dialog => dialog.accept("Draft 2025"));
  const [save] = await Promise.all([
    page.waitForRequest(request => request.method() === "POST" && request.url().endsWith("/api/platform/bookmarks")),
    draft.click(),
  ]);
  assert.match(save.postDataJSON().sql, /LIMIT 1$/);
  await page.getByRole("button", { name: "Draft 2025", exact: true }).waitFor();
  await run.click();
  await page.waitForURL(url => url.searchParams.get("limit") === "1");
  assert.equal(await rows.count(), 1);
  await page.getByRole("checkbox", { name: "SQL mode" }).check();
  const editor = page.getByLabel("Explore SQL");
  const sql = (await editor.inputValue()).replace(/LIMIT 1$/, "LIMIT 2");
  await editor.fill("");
  assert.ok(await draft.isDisabled());
  assert.ok(await run.isDisabled());
  await editor.fill(sql);
  assert.equal(await csv(), original.split("\n").slice(0, 2).join("\n") + "\n");
  await run.click();
  await page.waitForURL(url => url.searchParams.get("sql") === sql);
  await editor.fill("SELECT missing_column FROM (" + sql + ")");
  await run.click();
  await page.getByRole("alert").filter({ hasText: "missing_column" }).waitFor();
  assert.equal(new URL(page.url()).searchParams.get("sql"), sql);
  assert.equal(await rows.count(), 2);
  assert.equal(await csv(), original);
  // Exercise a real filter separately from SQL and limit edits.
  await page.getByRole("checkbox", { name: "SQL mode" }).uncheck();
  await limit.fill("2");
  await page.locator("select").filter({ has: page.locator('option[value="pos_team"]') }).selectOption("pos_team");
  await page.getByPlaceholder("value", { exact: true }).fill("Arizona");
  assert.equal(await csv(), original);
  await run.click();
  await page.waitForURL(url => url.searchParams.get("w.pos_team") === "Arizona" && !url.searchParams.has("sql"));
  assert.equal(await rows.count(), 1);
  assert.match(await rows.first().innerText(), /Arizona/);
}

async function checkDeletes(page, saved) {
  const remove = page.getByRole("button", { name: "Delete saved query Draft 2025" });
  const other = page.getByRole("button", { name: "Delete saved query Saved 2025" });
  const failure = page.getByText("Could not delete “Draft 2025”", { exact: true });
  for (const status of [401, 500, null]) {
    const gate = Promise.withResolvers();
    await page.route("**/api/platform/bookmarks?*", async route => {
      await gate.promise;
      if (!status) return route.abort("internetdisconnected");
      await route.fulfill({ status, json: { success: false } });
    }, { times: 1 });
    const count = await failure.count();
    try {
      await remove.click();
      assert.ok(await remove.isDisabled());
      assert.ok(await other.isEnabled());
    } finally {
      gate.resolve();
    }
    await failure.nth(count).waitFor();
    assert.ok(await remove.isEnabled());
  }
  await remove.click();
  await remove.waitFor({ state: "detached" });
  assert.ok(await saved.isVisible());
}
