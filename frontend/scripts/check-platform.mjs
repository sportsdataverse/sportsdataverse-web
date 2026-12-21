// Run from frontend after next build. Replay Data API and release inputs.
// The app, Auth.js decoder, membership gates, route handlers and UI are real.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { checkMember, memberQuery } from "./lib/check-member.mjs";
import { checkExplore } from "./lib/check-explore.mjs";
import { checkQueryResults } from "./lib/check-query-results.mjs";
import { checkSqlRace } from "./lib/check-sql-race.mjs";
import { encode } from "next-auth/jwt";
import { launchOptions, loadChromium } from "./lib/browser.mjs";

// First 12 teams alphabetically from the 2025 CFB weekly summaries parquet,
// through_week = 5. Keep the two EPA columns together for the efficiency preset.
const rows = JSON.parse(readFileSync(new URL("../test/fixtures/cfb-week5-options.json", import.meta.url), "utf8"));
// team_id projection, in release order, from cfb_team_summaries_weekly_2025.csv
// captured 2026-12-21. Keep all 2,132 rows to exercise the real preview cap.
const weekly = JSON.parse(readFileSync(new URL("../test/fixtures/cfb-2025-weekly-team-ids.json", import.meta.url), "utf8"))
  .map(team_id => ({ team_id }));
const columns = Object.keys(rows[0]);
const query = `schema=cfb&table=team_summaries_weekly&through_week=5&limit=${rows.length}&select=${columns.join(",")}`;
const cookie = "authjs.session-token";
const secret = randomBytes(32).toString("hex");
const key = randomBytes(24).toString("hex");
const requests = [];
const upstream = createServer((req, res) => {
  const { pathname, searchParams } = new URL(req.url, "http://127.0.0.1");
  res.setHeader("content-type", "application/json");
  if (req.headers.authorization !== `Bearer ${key}`) return res.writeHead(401).end("{}");
  requests.push(pathname);
  if (pathname === "/v1/schemas") return res.end(JSON.stringify({ schemas: ["cfb"] }));
  if (pathname === "/v1/cfb/tables") {
    const fields = { team_id: "BIGINT", pos_team: "VARCHAR", EPAplay_off: "DOUBLE", EPAplay_def: "DOUBLE" };
    return res.end(JSON.stringify({ schema_name: "cfb", tables: { team_summaries_weekly: fields } }));
  }
  if (pathname === "/v1/cfb/team_summaries_weekly" && searchParams.get("select") === "team_id" &&
      searchParams.get("season") === "2025" && searchParams.get("limit") === String(weekly.length)) {
    return res.end(JSON.stringify({ data: weekly, count: weekly.length }));
  }
  if (pathname === "/v1/cfb/team_summaries_weekly" && searchParams.get("through_week") === "5" &&
      ![...searchParams.keys()].some(k => k.startsWith("grid."))) {
    const select = searchParams.get("select");
    const limit = searchParams.get("limit");
    if (select === "team_id,pos_team" && limit === "1") {
      const { team_id, pos_team } = rows[0];
      return res.end(JSON.stringify({ data: [{ team_id, pos_team }], count: 1 }));
    }
    if (select === columns.join(",") && ["1", String(rows.length)].includes(limit)) {
      const offset = Number(searchParams.get("offset") ?? 0);
      const data = rows.slice(offset, offset + Number(limit));
      return res.end(JSON.stringify({ data, count: data.length }));
    }
  }
  res.writeHead(404).end("{}");
});

async function exercise(browser, base, membership) {
  const context = await browser.newContext({ baseURL: base });
  try {
    if (membership !== null) {
      const token = { provider: "github", login: "platform-test", isOrgMember: membership, membershipCheckedAt: Date.now() };
      const value = await encode({ token, secret, salt: cookie, maxAge: 300 });
      await context.addCookies([{ name: cookie, value, url: base, httpOnly: true, sameSite: "Lax" }]);
    }
    await context.route("**/*", route => new URL(route.request().url()).origin === base
      ? route.continue() : route.abort());
    const page = await context.newPage();
    const session = await (await context.request.get("/api/auth/session")).json();
    assert.equal(session?.isOrgMember ?? null, membership);
    const path = `/platform/query?${query}`;
    const response = await page.goto(path, { waitUntil: "domcontentloaded" });
    assert.equal(response.status(), 200);
    if (!membership) {
      await page.getByRole("button", { name: membership === null ? "Sign in with GitHub" : "Sign out" }).waitFor();
      assert.equal((await context.request.get(`/api/platform/query/run?${query}`)).status(), 401);
      assert.equal((await context.request.get(memberQuery, { maxRedirects: 0 })).status(), 401);
      assert.equal((await context.request.get("/pricing")).status(), 404);
      assert.equal(requests.length, 0, "a gated page or API contacted the warehouse");
      return;
    }

    const { team_id, pos_team } = rows[0];
    assert.deepEqual(await checkMember(context.request), { team_id, pos_team });
    const grid = page.getByRole("grid");
    const cell = grid.locator('[data-cell="0-1"]');
    await cell.waitFor();
    assert.equal(await grid.locator("tbody tr[data-row]").count(), rows.length);
    assert.equal((await cell.innerText()).trim(), rows[0].pos_team);
    await checkSqlRace(page, rows);
    await checkQueryResults(page, query, rows);
    await checkExplore(page);
    await page.goto(path);
    await cell.waitFor();
    await cell.focus();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("p");
    const pinned = `team_id:${rows[1].team_id}`;
    await page.waitForURL(url => url.searchParams.get("grid.pin") === pinned);
    await page.keyboard.press("s");
    await page.waitForURL(url => url.searchParams.get("grid.sort")?.endsWith("pos_team"));
    await page.reload();
    await cell.waitFor();
    await grid.locator("td[tabindex='0']").press("z");
    await page.waitForFunction(() => document.querySelectorAll("tbody tr[data-row]").length === 1);
    assert.equal((await cell.innerText()).trim(), rows[1].pos_team);
    assert.ok(requests.includes("/v1/schemas"));
    assert.ok(requests.includes("/v1/cfb/team_summaries_weekly"));
    assert.equal((await context.request.get("/pricing")).status(), 200);
    await page.getByRole("button", { name: "@platform-test" }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await page.waitForURL(base + "/");
    assert.equal(await (await context.request.get("/api/auth/session")).json(), null);
    assert.equal((await context.request.get(`/api/platform/query/run?${query}`)).status(), 401);
  } finally {
    await context.close();
  }
}

const mongo = new URL(process.env.E2E_MONGO_URL ?? "mongodb://127.0.0.1:27017");
assert.equal(mongo.protocol, "mongodb:");
assert.equal(mongo.hostname, "127.0.0.1");
const browser = await (await loadChromium()).launch(launchOptions());
let app;
try {
  upstream.listen(0, "127.0.0.1");
  await once(upstream, "listening");
  // Always own the server and its ephemeral session secret. No hosted base URL.
  app = spawn(process.execPath, ["--import", "./scripts/lib/replay-release.mjs", "node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "0"], {
    stdio: ["ignore", "pipe", "inherit"],
    env: {
      PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, NODE_ENV: "production",
      NEXT_TELEMETRY_DISABLED: "1", SUPABASE_URL: "http://127.0.0.1:1", SUPABASE_KEY: "local-only",
      AUTH_URL: "", NEXTAUTH_URL: "", NEXTAUTH_SECRET: secret, AUTH_SECRET: secret,
      SDV_TRIGGER_KEY: key, SDV_DATA_API_URL: `http://127.0.0.1:${upstream.address().port}`,
      SDV_SIGNUP_ENABLED: "0", MONGODB_URI: `mongodb://${mongo.host}`, DB_NAME: `e2e_${randomBytes(6).toString("hex")}`,
    },
  });
  let output = "";
  const base = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Next startup timeout")), 30000);
    app.once("exit", code => { clearTimeout(timer); reject(new Error(`Next exited ${code}`)); });
    function onStartup(chunk) {
      output += chunk;
      const url = output.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
      if (url && output.includes("Ready")) {
        clearTimeout(timer);
        app.stdout.off("data", onStartup);
        // Next normalizes loopback hosts to localhost for Auth.js redirects.
        resolve(url.replace("127.0.0.1", "localhost"));
      }
    }
    app.stdout.on("data", onStartup);
  });
  for (const membership of [null, false, true]) await exercise(browser, base, membership);
  console.log("Guest, non-member, member query, CSV, SQL race, Explore bookmarks, keyboard, reload, pricing and sign-out passed.");
} finally {
  app?.kill();
  upstream.close();
  upstream.closeAllConnections();
  await browser.close();
}
