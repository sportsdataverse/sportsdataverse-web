// Run on a pinned local production build. See mobile-render.md.
import { readdirSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { loadChromium, launchOptions } from "./lib/browser.mjs";

const viewport = { width: 390, height: 844 };

export function summarize(runs) {
  const owners = new Map();
  for (const row of runs) for (const { path } of row.scripts) {
    if (!owners.has(path)) owners.set(path, new Set());
    owners.get(path).add(row.route);
  }
  for (const row of runs) {
    row.sharedJS = 0;
    row.routeJS = 0;
    for (const script of row.scripts) {
      const key = owners.get(script.path).size > 1 ? "sharedJS" : "routeJS";
      row[key] += script.bytes;
    }
  }
  const medians = [];
  for (const route of new Set(runs.map(r => r.route))) {
    for (const cache of ["cold", "warm"]) {
      const rows = runs.filter(r => r.route === route && r.cache === cache);
      if (rows.length !== 3) throw new Error("Expected three runs per route and cache state");
      const values = { route, cache, lcpMs: null, bytes: null, sharedJS: null, routeJS: null, elements: null, maxTaskMs: null };
      for (const metric of ["lcpMs", "bytes", "sharedJS", "routeJS", "elements", "maxTaskMs"]) {
        const numbers = rows.map(r => r[metric]);
        values[metric] = numbers.every(Number.isFinite) ? numbers.sort((a, b) => a - b)[1] : null;
      }
      medians.push(values);
    }
  }
  return medians;
}

function observe() {
  window.renderLab = { tasks: [], largest: null };
  new PerformanceObserver(list => {
    for (const entry of list.getEntries()) {
      window.renderLab.largest = {
        tag: entry.element?.tagName, ms: entry.startTime,
        request: entry.url.startsWith("data:") ? "inline" : new URL(entry.url || location.href).pathname,
      };
    }
  }).observe({ type: "largest-contentful-paint", buffered: true });
  new PerformanceObserver(list => {
    for (const entry of list.getEntries()) {
      if (entry.duration > 50) window.renderLab.tasks.push(entry.duration);
    }
  }).observe({ type: "longtask", buffered: true });
}

function inspect() {
  const { largest, tasks } = window.renderLab;
  const resources = performance.getEntriesByType("resource");
  const nav = performance.getEntriesByType("navigation")[0];
  const scripts = resources.filter(r => r.initiatorType === "script" || /\.m?js($|\?)/.test(r.name))
    .map(r => ({ path: new URL(r.name).pathname, bytes: r.transferSize }));
  const points = new Set(Array.from(document.body.innerText, ch => ch.codePointAt(0)));
  const unusedRanges = [];
  for (const face of document.fonts) {
    for (const range of face.unicodeRange.split(",")) {
      const match = /^U\+([\da-f]+)(?:-([\da-f]+))?$/i.exec(range.trim());
      if (!match) continue;
      const low = parseInt(match[1], 16), high = parseInt(match[2] ?? match[1], 16);
      if (![...points].some(n => n >= low && n <= high)) unusedRanges.push({ family: face.family, range });
    }
  }
  const panels = [...document.querySelectorAll("main details,main section,main article")]
    .filter(n => n.getBoundingClientRect().top > innerHeight || !n.getClientRects().length ||
      (n.tagName === "DETAILS" && !n.open))
    .map(n => ({ label: n.querySelector("summary,h2,h3")?.textContent?.slice(0, 96), rows: n.querySelectorAll("li,tr").length }))
    .filter(p => p.rows > 0);
  const missingSize = [...document.querySelectorAll("main img")].filter(n =>
    !(Number(n.getAttribute("width")) > 0 && Number(n.getAttribute("height")) > 0))
    .map(n => n.src.startsWith("data:") ? "inline" : new URL(n.src, location.href).pathname);
  return {
    largest, lcpMs: largest?.ms ?? null, elements: document.querySelectorAll("*").length, scripts,
    bytes: resources.reduce((n, resource) => n + resource.transferSize, nav.transferSize),
    tasks, maxTaskMs: tasks.length ? Math.max(...tasks) : null, panels, missingSize, unusedRanges,
  };
}

async function pair(browser, origin, route, run, lag = 0) {
  // Playwright routing disables HTTP caching. Use interception only for the
  // separate delayed fixture and new browser contexts for cold samples.
  const context = await browser.newContext({ viewport, serviceWorkers: "block", isMobile: true });
  try {
    await context.addInitScript(observe);
    const page = await context.newPage();
    const url = origin + "/data/" + route;
    if (lag) await page.route(url, async handler => {
      const response = await handler.fetch();
      await delay(lag);
      await handler.fulfill({ response });
    });
    const rows = [];
    for (const cache of lag ? ["delayed"] : run === 0 ? ["cold"] : ["cold", "warm"]) {
      const response = await page.goto(url, { waitUntil: "networkidle" });
      if (!response?.ok() || new URL(page.url()).pathname !== "/data/" + route) {
        throw new Error("Unusable route " + route);
      }
      await page.locator("main h1").first().waitFor();
      if (lag) {
        await page.getByLabel("Find a dataset").fill("rebounds");
        await page.getByText(/matching dataset/).first().waitFor();
      }
      rows.push({ route, cache, run, lag, ...await page.evaluate(inspect) });
    }
    return rows;
  } finally {
    await context.close();
  }
}

async function main() {
  const base = new URL(process.env.BASE || "http://localhost:3000");
  const revision = process.env.REVISION;
  if (!["localhost", "127.0.0.1"].includes(base.hostname) || !/^https?:$/.test(base.protocol) ||
      !/^[a-f0-9]{40}$/.test(revision ?? "")) throw new Error("Use a loopback build and full REVISION");
  const selected = process.argv.slice(2);
  const candidates = selected.length ? [...new Set(selected)] :
    readdirSync("app/(site)/data", { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name);
  if (candidates.length < 5 || candidates.some(c => !/^[a-z-]+$/.test(c))) throw new Error("Supply at least five tool slugs");
  const chromium = await loadChromium();
  const browser = await chromium.launch(launchOptions());
  try {
    const ranking = [];
    for (const route of candidates) {
      const [row] = await pair(browser, base.origin, route, 0);
      ranking.push({ route, bytes: row.bytes });
    }
    ranking.sort((a, b) => b.bytes - a.bytes);
    const routes = new Set([...ranking.slice(0, 5).map(r => r.route), "catalog", "availability"]);
    const runs = [];
    for (const route of routes) for (let n = 1; n <= 3; n++) {
      runs.push(...await pair(browser, base.origin, route, n));
    }
    const fixture = await pair(browser, base.origin, "catalog", 1, 1000);
    console.log(JSON.stringify({ revision, viewport, ranking, medians: summarize(runs), runs, fixture }, null, 2));
  } finally {
    await browser.close();
  }
}
if (import.meta.main) await main();
