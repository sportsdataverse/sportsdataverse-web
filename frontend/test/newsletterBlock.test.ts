import assert from "node:assert/strict";
import test from "node:test";
import { newsletterCopy, template } from "../lib/newsletterBlock.ts";
import { privateReportPost } from "../lib/privateReports.ts";
import type { WorkspaceDeps } from "../lib/workspace.ts";

const id = "a".repeat(32);
const binding = { id, match: "player", equals: "A", column: "points" };
const payload = { action: "previewBlock", ...binding };
const request = (value: object = payload) => new Request("https://example.test", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(value),
});

function fixture() {
  const source = { owner: "gh:42", tier: "pro", timestamp: Date.now() - 60000, status: "completed",
    data: [{ player: "A", points: 0, hidden: "private" }], race: false };
  const calls: string[] = [];
  const deps: WorkspaceDeps = { enabled: true, owner: async () => "gh:42", send: async call => {
    assert.equal(call.owner, "gh:42");
    if (call.path === "/v1/me/usage")
      return Response.json({ owner: source.owner, tier: source.tier, features: ["bulk_export"], metered: true });
    const { action } = call.body as { action: string };
    calls.push(call.path + "/" + action);
    if (call.path === "/v1/me/projects")
      return Response.json({ items: [{ id, name: "<p>A & B</p>", query: { league: "nba", table: "stats" } }] });
    assert.equal(call.path, "/v1/me/schedules");
    if (action === "result") {
      if (source.race) source.timestamp++;
      return Response.json({ data: source.data });
    }
    assert.equal(action, "list");
    return Response.json({ items: [{ query_id: id, status: source.status, last_at: new Date(source.timestamp).toISOString() }] });
  } };
  return { deps, source, calls };
}

test("newsletter refresh keeps editorial copy local and rechecks owner without sending", async () => {
  const { deps, source, calls } = fixture();
  assert.equal((await privateReportPost(request(), deps)).status, 404);
  assert.equal((await privateReportPost(request({ ...payload, owner: "gh:other" }), deps, true)).status, 400);
  source.owner = "gh:other";
  assert.equal((await privateReportPost(request(), deps, true)).status, 404);
  source.owner = "gh:42";
  source.tier = "plus";
  assert.equal((await privateReportPost(request(), deps, true)).status, 404);
  assert.equal(calls.length, 0);
  source.tier = "pro";
  const draft = template.parse({ ...binding, before: "<b>Points</b> ", after: " this week" });
  const res = await privateReportPost(request(), deps, true);
  assert.match(res.headers.get("cache-control")!, /no-store/);
  const first = await res.json();
  assert.ok(!JSON.stringify(first).includes("private"));
  assert.equal(newsletterCopy(draft, first, false, Date.now()), null);
  const initial = newsletterCopy(draft, first, true, Date.now())!;
  assert.match(initial.plain, /Points<\/b> 0 this week/);
  assert.match(initial.html, /&lt;p&gt;A &amp; B&lt;\/p&gt;/);
  assert.ok(!initial.html.includes("<b>"));
  source.timestamp += 30000;
  source.data[0].points = 16;
  const next = await (await privateReportPost(request(), deps, true)).json();
  const revised = newsletterCopy(draft, next, true, Date.now())!;
  assert.equal(initial.plain.replace(" 0 ", " 16 ").replace(first.asOf, next.asOf), revised.plain);
  assert.equal(initial.html.replace(" 0 ", " 16 ").replace(first.asOf, next.asOf), revised.html);
  assert.equal(newsletterCopy(draft, next, true, next.expires), null);
  assert.equal(newsletterCopy(draft, null, true, Date.now()), null);
  assert.ok(calls.every(c => c.endsWith("/list") || c.endsWith("/result")));
});

test("expired, failed, raced or ambiguous results cannot generate a block", async () => {
  for (const failure of ["expired", "failed", "changed", "duplicate", "unsafe"]) {
    const { deps, source } = fixture();
    if (failure === "expired") source.timestamp -= 86400000;
    if (failure === "failed") source.status = "failed";
    if (failure === "changed") source.race = true;
    if (failure === "duplicate") source.data.push(source.data[0]);
    if (failure === "unsafe") source.data[0].points = Number.MAX_SAFE_INTEGER + 1;
    assert.equal((await privateReportPost(request(), deps, true)).status, 404);
  }
});
