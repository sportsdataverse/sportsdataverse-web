// Exercise the very first tap. Waiting for "load" or locator.click() can
// skip the gap between the streamed HTML and the client handlers.
import assert from "node:assert/strict";
import { launchOptions, loadChromium } from "./lib/browser.mjs";

const base = process.env.BASE ?? "http://localhost:3000";
const browser = await (await loadChromium()).launch(launchOptions());
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false, latency: 150, downloadThroughput: 204800, uploadThroughput: 96000,
  });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  // Track fallback re-entry even when the browser preserves the tap.
  await page.addInitScript(() => {
    let shown = false;
    function sample() {
      const visible = document.querySelector('main input[name="package-search"]')?.getClientRects().length;
      if (shown && !visible) {
        performance.mark("directory-disappeared");
        return;
      }
      if (visible) shown = true;
      requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  });
  const response = await page.goto(new URL("/packages", base).href, { waitUntil: "commit" });
  assert.equal(response?.status(), 200);
  const target = await page.waitForFunction(() => {
    const label = document.querySelector('main input[value="Python"]')?.closest("label");
    if (!label?.getClientRects().length || !document.querySelector("main section h3")?.getClientRects().length) return;
    const { x, y, width, height } = label.getBoundingClientRect();
    return { x: x + width / 2, y: y + height / 2 };
  });
  const { x, y } = await target.jsonValue();
  await page.touchscreen.tap(x, y);
  await page.waitForLoadState("load");
  const python = page.getByRole("radio", { name: "Python", exact: true });
  const cards = page.locator("main section h3:visible");
  await page.waitForFunction(() => document.querySelectorAll("main section h2").length === 1);
  assert.ok(await python.isChecked(), "first tap was lost");
  const api = await page.request.get(new URL("/api/packages", base).href);
  assert.equal(api.status(), 200);
  const { message: packages } = await api.json();
  for (const pkg of packages) {
    for (const key of ["createdBy", "updatedBy", "submittedBy", "orgTierRequested"]) {
      assert.ok(!(key in pkg), `public package includes ${key}`);
    }
  }
  const pythonPackages = packages.filter(p => p.repoType === "Python");
  const titles = pythonPackages.map(p => p.title).sort();
  assert.ok(titles.includes("sportsdataverse"));
  assert.equal(await page.locator("main section h3").count(), titles.length, "duplicate hidden cards");
  assert.deepEqual((await cards.allTextContents()).sort(), titles);

  // Other packages can mention the flagship in their description.
  const query = "sportsdataverse";
  const matches = pythonPackages
    .filter(p => [p.title, p.sports, p.content].some(field => String(field).toLowerCase().includes(query)))
    .map(p => p.title).sort();
  await page.getByRole("textbox", { name: "Search packages" }).fill(query);
  await page.waitForFunction(count =>
    [...document.querySelectorAll("main section h3")].filter(el => el.getClientRects().length).length === count,
    matches.length
  );
  assert.deepEqual((await cards.allTextContents()).sort(), matches);
  const logo = page.locator('main img[src*="sdv-py-logo"]:visible').first();
  await logo.scrollIntoViewIfNeeded();
  await logo.evaluate(img => img.decode());
  assert.equal(await page.evaluate(() => performance.getEntriesByName("directory-disappeared").length), 0);
  await page.getByRole("textbox", { name: "Search packages" }).fill("");
  await page.getByText("All", { exact: true }).and(page.locator("main label span")).click();
  await page.waitForFunction(count => document.querySelectorAll("main section h3").length === count, packages.length);
  await page.setViewportSize({ width: 320, height: 844 });
  await page.evaluate(() => document.fonts.ready);
  assert.deepEqual(await cards.evaluateAll(nodes => nodes
    .filter(el => el.scrollWidth > el.clientWidth + 1)
    .map(el => el.textContent)), [], "clipped package names on narrow phones");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  console.log("First tap, catalog parity, search, logo and narrow layout passed");
} finally {
  await browser.close();
}
