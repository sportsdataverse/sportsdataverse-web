import assert from "node:assert/strict";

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
          if (!window.holdQuery || event.data?.type !== "QUERY_RESULT") return;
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
  await page.goto(`/platform/explore?tag=${tag}&season=2025&limit=2`);
  const first = page.locator("tbody tr[data-row]").first();
  await first.filter({ hasText: "Massachusetts" }).waitFor();
  page.once("dialog", dialog => dialog.accept("Saved 2025"));
  await page.getByRole("button", { name: "Save query", exact: true }).click();
  const saved = page.getByRole("button", { name: "Saved 2025", exact: true });
  await saved.waitFor();
  const run = page.getByRole("button", { name: "Run", exact: true });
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
  await run.click();
  await first.filter({ hasText: "Massachusetts" }).waitFor();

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
