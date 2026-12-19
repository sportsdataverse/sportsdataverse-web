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
  const titles = packages.filter(p => p.repoType === "Python").map(p => p.title);
  assert.ok(titles.includes("sportsdataverse"));
  assert.deepEqual((await cards.allTextContents()).sort(), titles.sort());
  await page.getByRole("textbox", { name: "Search packages" }).fill("sportsdataverse");
  await page.waitForFunction(() =>
    [...document.querySelectorAll("main section h3")].filter(el => el.getClientRects().length).length === 1
  );
  assert.deepEqual(await cards.allTextContents(), ["sportsdataverse"]);
  const logo = page.locator('main img[src*="sdv-py-logo"]:visible').first();
  await logo.scrollIntoViewIfNeeded();
  await logo.evaluate(img => img.decode());
  console.log("First tap, catalog parity, search and sdv-py logo passed");
} finally {
  await browser.close();
}
