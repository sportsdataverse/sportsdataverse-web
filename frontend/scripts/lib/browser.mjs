// Shared browser plumbing for visual-check.mjs and walkthrough.mjs: resolve playwright-core
// without making it a repo dependency, launch the installed Chrome, and open a context that
// renders the site the way a visitor who picked {device, scheme} sees it.
import { delimiter, join } from 'node:path';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';

export async function loadChromium() {
  try { return (await import('playwright-core')).chromium; } catch {}
  const req = createRequire(import.meta.url);
  const roots = [];
  try { roots.push(execSync('npm root -g', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()); } catch {}
  roots.push(...(process.env.NODE_PATH ?? '').split(delimiter).filter(Boolean));
  for (const base of roots) {
    try { return req(join(base, 'playwright-core')).chromium; } catch {}
  }
  console.error('playwright-core not found. Install it (it downloads no browser): `npm i -g playwright-core`, then re-run.');
  process.exit(2);
}

export function launchOptions() {
  const args = process.env.VISUAL_CHECK_NO_SANDBOX ? ['--no-sandbox'] : [];
  return process.env.VISUAL_CHECK_EXECUTABLE
    ? { executablePath: process.env.VISUAL_CHECK_EXECUTABLE, args }
    : { channel: 'chrome', args };
}

// the review matrix -- never fewer than these four per route
export const DEVICES = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'mobile', width: 390, height: 844 },
];
export const SCHEMES = ['light', 'dark'];

export const slug = (r) => (r === '/' ? 'home' : r.replace(/^\/+|\/+$/g, '').replace(/[^\w-]+/g, '-'));

// Theme: next-themes runs with defaultTheme="dark" (app/providers.tsx), so emulating
// prefers-color-scheme alone never shows light mode. Seed next-themes' `theme` key in
// localStorage before any script runs AND emulate the matching color scheme.
export async function newThemedContext(browser, device, scheme, extra = {}) {
  const ctx = await browser.newContext({
    viewport: { width: device.width, height: device.height },
    colorScheme: scheme,
    deviceScaleFactor: 2,
    ...extra,
  });
  await ctx.addInitScript((t) => { try { localStorage.setItem('theme', t); } catch {} }, scheme);
  // keep deployment-only requests out: the Vercel Toolbar (injected into Previews) and
  // Plausible (production only; a screenshot run must not count as a pageview)
  await ctx.route(/^https:\/\/(vercel\.live|plausible\.io)\//, (r) => r.abort());
  return ctx;
}

// Which theme the page actually rendered -- the class next-themes applied to <html>.
export const appliedScheme = (page) =>
  page.evaluate(() => (document.documentElement.classList.contains('dark') ? 'dark' : 'light'));

// Why a page never went network-idle. `networkidle` gives up with only "Timeout exceeded", which
// does not say what kept the page busy; this names it: the requests still open (with the reply
// status, if one arrived), the last ones started (a page that keeps polling), and console errors.
// `.refused()` lists every 4xx/5xx reply with the headers that say who sent it (the app, or
// Vercel in front of it), for runs that passed too.
// Diagnostics only: it changes no wait and no pass/fail rule. Query strings are left out of the log.
export function watchRequests(page, now = Date.now) {
  const t0 = now();
  const open = new Map();
  const started = [];
  const errors = [];
  const refused = [];
  const address = (url) => {
    try {
      const u = new URL(url);
      return u.protocol === 'data:' || u.protocol === 'blob:' ? u.protocol : u.origin + u.pathname;
    } catch { return ''; }
  };
  const label = (r) => `${r.method()} ${address(r.url())}`;
  const sec = (ms) => `${(ms / 1000).toFixed(1)}s`;
  page.on('request', (r) => { open.set(r, { at: now(), status: null }); started.push(`${sec(now() - t0)} ${label(r)}`); });
  page.on('response', (s) => {
    const o = open.get(s.request());
    if (o) o.status = s.status();
    if (s.status() < 400) return;
    const h = s.headers();
    const from = ['server', 'x-vercel-mitigated', 'x-vercel-error', 'x-matched-path', 'content-type', 'content-length']
      .filter((k) => h[k]).map((k) => `${k}: ${h[k]}`).join(', ');
    refused.push(`${label(s.request())} ${s.status()} (${from || 'no telling headers'})`);
  });
  for (const done of ['requestfinished', 'requestfailed']) page.on(done, (r) => open.delete(r));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const text = m.text().replace(/(https?:\/\/[^\s?'"]+)\?[^\s'"]*/g, '$1').slice(0, 200);
    errors.push(`${text} ${address(m.location().url)}`.trim());
  });
  const report = () => {
    const stuck = [...open].map(([r, o]) => `${label(r)} (open ${sec(now() - o.at)}, ${o.status === null ? 'no reply' : `replied ${o.status}, body not finished`})`);
    return [
      `still open: ${stuck.length ? stuck.join('; ') : 'none'}`,
      `last started: ${started.slice(-5).join('; ') || 'none'}`,
      `refused: ${refused.slice(-5).join('; ') || 'none'}`,
      `console errors: ${errors.slice(-5).join(' | ') || 'none'}`,
    ].map((l) => `\n    ${l}`).join('');
  };
  report.refused = () => [...refused];
  return report;
}
