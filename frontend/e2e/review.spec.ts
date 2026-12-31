import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function accessible(page: Page) {
  await expect(page.getByRole("main")).toHaveCount(1);
  expect(await page.evaluate(() => document.body.scrollWidth <= window.innerWidth)).toBe(true);
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) }))).toEqual([]);
}

test.beforeEach(async ({ page, baseURL }, info) => {
  await page.addInitScript(theme => localStorage.setItem("theme", theme), info.project.use.colorScheme!);
  await page.route("**/*", route => new URL(route.request().url()).origin === baseURL
    ? route.continue() : route.abort());
});

for (const name of ["visibility", "access", "onboarding"]) {
  test("signed-out " + name + " keeps admin results private", async ({ page }) => {
    const path = "/platform/admin/" + name + "?role=admin&plan=team";
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    const signIn = page.getByRole("button", { name: "Sign in with GitHub" });
    await expect(signIn).toBeVisible();
    await signIn.focus();
    await expect(signIn).toBeFocused();
    await expect(page.getByRole("combobox")).toHaveCount(0);
    await expect(page.locator('a[href="/platform/admin/access"]')).toHaveCount(0);
    const flight = await page.request.get(path + "&_rsc", { headers: { RSC: "1" }, maxRedirects: 0 });
    expect(flight.status()).toBe(200);
    expect(flight.headers()["content-type"]).toContain("text/x-component");
    for (const body of [await response!.text(), await flight.text()]) {
      expect(/Rehearse paid onboarding|Test progress|Clear test and restart|Approved pilot/.test(body)).toBe(false);
      // Avoid logging whole server payloads when a check fails.
      expect(/Swap visitors|Reset preview|Exact plan match|Scale \(staged\)|Compare plan access|Organization owner|Revoked seat|Manage seats|Swap plans|Staged only/.test(body)).toBe(false);
    }
    await accessible(page);
  });
}

test("distribution chart, count and CSV agree after filtering", async ({ page }) => {
  await page.goto("/data/distribution");
  const main = page.getByRole("main");
  const button = (name: string) => main.getByRole("button", { name, exact: true });
  await button("Try practice scores").press("Enter");
  await main.getByRole("combobox", { name: "Missing values", exact: true }).selectOption("NA");
  await main.getByRole("checkbox", { name: /Remove exact/ }).check();
  await main.getByRole("combobox", { name: "Requested bins", exact: true }).selectOption("5");
  await main.getByLabel("Percentile (0–100)").fill("50");
  await expect(main.getByText(/8 numeric · 2 missing · 1 other · 1 repeat removed/)).toBeVisible();
  await expect(main.getByText("P50 · 14.5", { exact: true })).toBeVisible();
  await main.getByRole("checkbox", { name: /Plot cumulative/ }).check();
  const marks = main.locator('svg[aria-label="Cumulative in source order"] path');
  await expect(marks).toHaveCount(5);
  await accessible(page);

  async function download(name: string) {
    const [file] = await Promise.all([page.waitForEvent("download"), button(name).click()]);
    const chunks = [];
    for await (const chunk of await file.createReadStream()) chunks.push(chunk);
    return Buffer.concat(chunks).toString("utf8").trim();
  }
  const summary = await download("Save summary CSV");
  expect(summary).toContain('"14.5"');
  expect(summary).not.toContain("points");
  const bins = await download("Save bins CSV");
  expect(bins.split(/\r?\n/).length - 1).toBe(await marks.count());
  expect(bins.split(/\r?\n/).at(-1)).toMatch(/"8"$/);
  await main.getByRole("combobox", { name: "Review rows", exact: true }).selectOption("Excluded");
  const excluded = await download("Save matching rows CSV");
  expect(excluded.split(/\r?\n/)).toHaveLength(5);
  expect(excluded).not.toContain("pending");
  await main.getByRole("combobox", { name: "Numeric field", exact: true }).selectOption("0");
  await expect(button("Save summary CSV")).toHaveCount(0);
  await accessible(page);
});
