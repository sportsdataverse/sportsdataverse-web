import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beaconBatch, record, subject, summarize } from "../lib/activation.ts";
import { deletePost } from "../lib/accountData.ts";
import { projectsPost } from "../lib/projects.ts";
import { seasonExport } from "../lib/seasonExport.ts";
import { workspacePost, type WorkspaceDeps } from "../lib/workspace.ts";
import { initialQuery } from "../lib/workspaceQuery.ts";
import { fakeDb } from "./fakeDb.ts";

const day = (d: number) => new Date(d * 86_400_000);
const owner = "email:customer@example.org";
const key = subject(owner, "test secret");
const second = subject("gh:other", "test secret");

test("milestones count once under the first verified plan across retries, upgrades and concurrent saves", async () => {
  const { db, dump } = fakeDb();
  await record(db, key, "visit", day(0), "plus");
  await record(db, key, "visit", day(0), "team");
  assert.deepEqual(await record(db, key, "query", day(0)), ["query"]);
  assert.deepEqual(await record(db, key, "query", day(0)), []);
  const saves = await Promise.all([record(db, key, "save", day(0)), record(db, key, "save", day(0))]);
  assert.deepEqual(saves.flat(), ["save"]);
  assert.deepEqual(await record(db, key, "visit", day(2)), []);
  assert.deepEqual(await record(db, key, "export", day(2)), ["export", "returned"]);
  assert.deepEqual(await record(db, key, "export", day(3)), []);
  await record(db, second, "query", day(6), "scale");
  const rows = dump("workspace_activation");
  assert.equal(rows.length, 2);
  assert.deepEqual(Object.keys(rows[0]).sort(), ["_id", "expiresAt", "export", "plan", "query", "returned", "save"]);
  assert.deepEqual(await summarize(rows as { expiresAt: Date }[], day(7)), [
    { plan: "Hobby", accounts: 1, queries: 1, saves: 1, exports: 1, eligible: 1, returned: 1 },
    { plan: "Scale", accounts: 1, queries: 1, saves: 0, exports: 0, eligible: 0, returned: 0 },
  ]);
  assert.deepEqual(await summarize(rows as { expiresAt: Date }[], day(100)), []);
  await record(db, key, "delete", day(8));
  assert.deepEqual(dump("workspace_activation").map(r => r._id), [second]);
});

test("returns include 24h and 7d exactly, excluding same-day retries and late activity", async () => {
  for (const [elapsed, expected] of [[86_399_999, false], [86_400_000, true], [604_800_000, true], [604_800_001, false]] as const) {
    const { db } = fakeDb();
    await record(db, key, "query", day(0));
    assert.deepEqual(await record(db, key, "query", new Date(elapsed)), expected ? ["returned"] : []);
  }
});

test("only the server's fixed fields survive in analytics and staff access gates the read", async () => {
  const { db, dump } = fakeDb();
  assert.notEqual(key, subject(owner, "other secret"));
  assert.throws(() => subject(owner, ""));
  const firsts = await record(db, key, "query", day(0), owner);
  const batch = beaconBatch(firsts);
  assert.deepEqual(batch, { events: [{ table: "client_event", row: {
    type: "platform_action", name: "workspace_first_query", path: "/workspace", value: null, login: null,
  } }] });
  assert.ok(!JSON.stringify(batch).includes(key));
  assert.ok(!JSON.stringify(dump("workspace_activation")).includes(owner));
  const page = readFileSync("app/(platform)/platform/staff/activation/page.tsx", "utf8");
  assert.match(page, /function ActivationPage\(\) \{\s*if \(!\(await requireStaff\(\)\)\) return null;/);
});

test("only validated successes trigger tracking and no query fields cross that boundary", async () => {
  const tracked: unknown[][] = [];
  const deps: WorkspaceDeps = {
    enabled: true, owner: async () => owner,
    track: (...data) => tracked.push(data),
    send: async () => Response.json({ data: [{ secret: "result" }] }),
  };
  const query = initialQuery("nba", "schedule");
  const request = (body: object) => new Request("https://example.org/", { method: "POST", body: JSON.stringify(body) });
  const run = () => request({ action: "query", ...query, owner: "gh:other", token: "credential" });
  const save = () => request({ action: "save", query, project: "Research", name: "Personal" });
  assert.equal((await workspacePost(run(), deps)).status, 200);
  const deny = { ...deps, send: async () => new Response("", { status: 403 }) };
  await workspacePost(run(), deny);
  await projectsPost(save(), deny);
  const projects = { ...deps, send: async () => Response.json({ items: [], limit: 3 }) };
  await projectsPost(save(), projects);
  await projectsPost(request({ action: "list" }), projects);
  const download = () => new Request("https://example.org/", { method: "POST", body:
    new URLSearchParams({ league: "nba", table: "schedule", season: "2025", format: "csv" }) });
  await seasonExport(download(), deny);
  await seasonExport(download(), { ...deps, send: async () => new Response("data", { headers: { "Content-Type": "text/csv" } }) });
  assert.deepEqual(tracked, [[owner, "query"], [owner, "save"], [owner, "export"]]);
});

test("a CSV start requires the current session and a same-origin event without query data", async () => {
  const tracked: unknown[][] = [];
  const deps: WorkspaceDeps = {
    enabled: true, owner: async () => owner, track: (...args) => tracked.push(args),
    send: async () => { throw new Error("unexpected data read"); },
  };
  const csv = (site: string, extra = {}) => new Request("https://example.org/", {
    method: "POST", headers: { "Sec-Fetch-Site": site, "Content-Type": "application/json" },
    body: JSON.stringify({ action: "csv_export", ...extra }),
  });
  assert.equal((await workspacePost(csv("same-origin"), { ...deps, owner: async () => undefined })).status, 401);
  assert.equal((await workspacePost(csv("cross-site"), deps)).status, 400);
  assert.equal((await workspacePost(csv("same-origin", { filter: "private" }), deps)).status, 400);
  assert.equal((await workspacePost(csv("same-origin"), deps)).status, 204);
  assert.deepEqual(tracked, [[owner, "export"]]);
});

test("cleanup follows only a confirmed account deletion", async () => {
  const cleared: string[] = [];
  for (const status of [403, 200]) {
    const req = new Request("https://example.org/", { method: "POST", body: JSON.stringify({ confirm_email: "customer@example.org" }) });
    await deletePost(req, { enabled: true, owner: async () => owner, limited: async () => null,
      send: async () => Response.json({}, { status }) }, id => cleared.push(id));
  }
  assert.deepEqual(cleared, [owner]);
});
