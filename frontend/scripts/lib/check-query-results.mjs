import assert from "node:assert/strict";

export async function checkQueryResults(page, query, rows) {
  const button = name => page.getByRole("button", { name, exact: true });
  const duplicate = query + "&through_week=6";
  const repeatedTable = query + "&table=team_summaries_weekly";
  for (const params of [duplicate, duplicate + "&format=csv", repeatedTable]) {
    const response = await page.request.get("/api/platform/query/run?" + params);
    assert.equal(response.status(), 400);
  }
  const requests = [];
  const track = req => {
    if (req.url().includes("/api/platform/query/run?")) requests.push(req.url());
  };
  page.on("request", track);
  await page.goto("/platform/query?" + repeatedTable);
  await page.getByText(/Remove duplicate parameters.*table/).waitFor();
  await page.goto("/platform/query?" + duplicate);
  await page.getByText(/Duplicate or reserved filter keys: through_week/).waitFor();
  const invalid = page.locator("input[aria-invalid=true]");
  assert.equal(await invalid.count(), 2);
  for (const input of await invalid.all()) {
    assert.match(await input.evaluate(el => el.ariaDescribedByElements[0].textContent), /through_week/);
  }
  for (const name of ["Run", "CSV", "curl"]) assert.ok(await button(name).isDisabled());
  assert.equal(await page.locator("pre").filter({ hasText: "curl -H" }).count(), 0);
  await button("Remove filter").last().click();
  await page.waitForURL(url => url.searchParams.getAll("through_week").length === 1);
  page.off("request", track);
  assert.deepEqual(requests, []);
  await button("Run").click();
  await page.getByText("API returned 12 rows", { exact: true }).waitFor();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(page.url()).origin });
  await button("curl").click();
  const curl = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(curl, /through_week=5/);
  assert.doesNotMatch(curl, /through_week=6/);

  const paged = new URLSearchParams(query);
  paged.set("limit", "1");
  paged.set("offset", "1");
  await page.goto("/platform/query?" + paged);
  await page.getByText("API returned 1 row", { exact: true }).waitFor();
  assert.equal(await page.getByLabel("offset", { exact: true }).inputValue(), "1");
  assert.equal(new URL(page.url()).searchParams.get("offset"), "1");
  assert.match(await page.locator("tbody tr[data-row]").first().innerText(), new RegExp(rows[1].pos_team));
  assert.match(await page.locator("pre").filter({ hasText: "curl -H" }).innerText(), /offset=1/);
  await page.route("**/api/platform/query/run?*", route => route.abort(), { times: 1 });
  const [csv] = await Promise.all([
    page.waitForRequest(req => req.url().includes("format=csv")),
    button("CSV").click(),
  ]);
  assert.equal(new URL(csv.url()).searchParams.get("offset"), "1");

  await page.goto("/platform/query?schema=cfb&table=team_summaries_weekly&season=2025&select=team_id&limit=2132");
  await page.getByText("API returned 2,132 rows", { exact: true }).waitFor();
  const toggle = button("SQL on result");
  await toggle.click();
  const editor = page.getByLabel("SQL on API rows");
  for (const [limit, expected] of [
    [0, "SQL returned 0 rows"],
    [1, "SQL returned 1 row"],
    [2000, "SQL returned 2,000 rows"],
    [2100, "SQL returned 2,100 rows · showing the first 2,000"],
  ]) {
    await editor.fill("SELECT team_id FROM result LIMIT " + limit);
    await button("Run SQL").click();
    await page.getByText(expected, { exact: true }).waitFor();
    await page.getByText(/API returned 2,132 rows · cfb/).waitFor();
  }
  // A failed replacement must leave the visible transformation intact.
  await page.route("**/api/platform/query/run?*", route => route.fulfill({ status: 500, json: {} }), { times: 1 });
  await button("Run").click();
  await page.getByText("Query failed", { exact: true }).first().waitFor();
  await page.getByText(/SQL returned 2,100 rows/).waitFor();
  await page.setViewportSize({ width: 320, height: 720 });
  try {
    await toggle.click();
    assert.ok(await editor.isHidden());
    const raw = button("back to raw rows");
    for (const control of [toggle, raw]) {
      const box = await control.boundingBox();
      assert.ok(box && box.x >= 0 && box.x + box.width <= 320, JSON.stringify(box));
    }
    await toggle.click();
    assert.match(await editor.inputValue(), /LIMIT 2100/);
    await toggle.click();
    await raw.click();
    await page.getByText("API returned 2,132 rows", { exact: true }).waitFor();
  } finally {
    await page.setViewportSize({ width: 1280, height: 720 });
  }
}
