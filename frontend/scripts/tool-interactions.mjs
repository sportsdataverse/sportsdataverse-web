// Run against a trusted preview. Redirect stdout to a JSON file for a repeatable record.
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";

const base = new URL(process.argv[2]);
if (base.username || base.password || !["https:", "http:"].includes(base.protocol)) throw Error("Expected a site origin");
const route = "/data/tools";
const inputs = ["csv", "NBA", "group csv summarize"];
const viewport = { width: 390, height: 844 };
const cpu = 4;
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport, reducedMotion: "reduce" });
  const session = await page.context().newCDPSession(page);
  await session.send("Emulation.setCPUThrottlingRate", { rate: cpu });
  await page.goto(base.origin + route, { waitUntil: "domcontentloaded" });
  const browse = page.locator("#browse");
  const search = browse.getByRole("searchbox");
  await page.waitForFunction(() => performance.getEntriesByName("sdv-tools-ready").length > 0);
  await page.evaluate(() => {
    window.toolShifts = [];
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) {
        window.toolShifts.push({ score: entry.value, recentInput: entry.hadRecentInput });
      }
    }).observe({ type: "layout-shift" });
  });
  const firstEditMs = await search.evaluate(async (field, query) => {
    field.focus();
    // Time the input event through the next painted frame, excluding navigation.
    const start = performance.now();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(field, query);
    field.dispatchEvent(new Event("input", { bubbles: true }));
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return performance.now() - start;
  }, inputs[0]);
  for (const term of inputs.slice(1)) await search.fill(term);
  const link = browse.getByRole("link", { name: "Summarize a CSV", exact: true });
  await link.waitFor();
  assert.equal(await browse.locator("li").count(), 1);
  await page.setViewportSize({ width: viewport.height, height: viewport.width });
  assert.equal(await search.inputValue(), inputs.at(-1));
  await page.setViewportSize(viewport);
  const panel = page.getByText("Named projects on this device", { exact: true });
  await panel.focus();
  const started = await page.evaluate(() => performance.now());
  await panel.press("Enter");
  await page.getByLabel("Project name").waitFor();
  const drawerMs = await page.evaluate(t => performance.now() - t, started);
  await panel.press("Enter");
  await link.evaluate(node => node.scrollIntoView({ block: "center" }));
  const before = await page.evaluate(() => window.scrollY);
  const shifts = await page.evaluate(() => window.toolShifts);
  await link.click();
  await page.waitForURL("**/data/summarize");
  await page.goBack();
  await page.waitForFunction(term => document.querySelector("#browse input")?.value === term, inputs.at(-1));
  await page.waitForFunction(y => Math.abs(window.scrollY - y) <= 8, before);
  console.log(JSON.stringify({ route, viewport, inputs, cpu, firstEditMs, drawerMs, shifts, before,
    restored: await page.evaluate(() => window.scrollY) }, null, 2));
} finally {
  await browser.close();
}
