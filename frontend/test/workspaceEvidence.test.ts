import test from "node:test";
import assert from "node:assert/strict";
import { createTable } from "@sportsdataverse/sdvtables";
import { resultTable } from "../lib/resultTable.ts";
import { workspacePost, type WorkspaceDeps } from "../lib/workspace.ts";
import { answer, evidenceAccess, interpret } from "../lib/workspaceEvidence.ts";
import { initialQuery } from "../lib/workspaceQuery.ts";

const dataset = initialQuery("nba", "player_stats");
const query = { ...dataset, limit: 5, order: "pts", descending: true, column: "season", value: "2025" };
const approved = { action: "evidence", approved: true, query };
const owner = "gh:customer";
const account = { owner, tier: "pro", metered: true, quota: 1000, used: 999 };

test("interpret complete questions, discarding any unrelated filters from a previous run", () => {
  assert.deepEqual(interpret("Top 5 by pts in 2025", dataset), { query });
  assert.deepEqual(interpret("Top 5 rows for 2025 by PTS?", dataset), { query });
  assert.deepEqual(interpret("What was the highest pts in 2025?", dataset), { query: { ...query, limit: 1 } });
  assert.deepEqual(interpret("Who had the fewest ast?", query), {
    query: { ...dataset, limit: 1, order: "ast" },
  });
  assert.deepEqual(interpret("Bottom 3 by ast where minutes >= 500", query), {
    query: { ...dataset, limit: 3, order: "ast", column: "minutes", operator: "gte", value: "500" },
  });
});

test("ambiguous, impossible, oversized and unsupported questions produce only clarification", () => {
  for (const question of [
    "", "Who was best?", "Top 0 by pts", "Top 26 by pts", "Top 1 by pts in 0000",
    "Top 2 by pts where season = 0000", "Top 2 by pts and ast", "Top 5 by pts in 2025 where ast > 5",
    "Top 5 for 2025 by pts in 2026", "Top 5 by pts where x = 2 and y = 3",
    "Top 5 by pts; drop table", "Bottom 2 by pts__lte", "Bottom 2 by pts where x >= 9e999",
    "Top 5 by pts" + " ".repeat(161), "What will be the highest pts next week?",
  ]) {
    assert.ok("clarify" in interpret(question, dataset), question);
  }
});

test("cite numeric cells only, preserve precision and ties through interactive sorting", () => {
  const rows = [{ id: 1 }, { id: 2, pts: -1.003 }, { id: 3, pts: -5 }, { id: 4, pts: -1.003 }];
  assert.match(answer(query, rows), /Highest pts among 3 numeric values returned was -1.003\. See source rows 2, 4\./);
  assert.match(answer({ ...query, descending: false }, rows), /Lowest pts .* -5\. See source row 3\./);
  assert.match(answer(query, [{ full_name: "A", pts: 20 }]), /source row 1 \(full_name = "A"\)/);
  assert.match(answer(query, []), /No matching rows/);
  assert.match(answer(query, [{ pts: "5" }, { pts: null }, { pts: Infinity }]), /No numeric values/);
  const model = resultTable(rows, false, true)!;
  const table = createTable(model.spec, model.rows);
  table.setSort("c0", "desc");
  assert.equal(table.rows[0].source, 4);
  assert.equal(table.rows[0].c1, "-1.003");
  assert.equal(resultTable(rows)!.spec.columns.length, 1);
});

function request(body: unknown, site = "same-origin", type = "application/json") {
  return new Request("https://example.org/api/account/workspace", { method: "POST",
    headers: { "content-type": type, "sec-fetch-site": site }, body: JSON.stringify(body) });
}

function fixture(usage: unknown = account, data: unknown = [{ pts: 12 }]) {
  const calls: string[] = [];
  const events: string[] = [];
  const deps: WorkspaceDeps = {
    enabled: true,
    owner: async () => owner,
    send: async (call) => {
      calls.push(call.path);
      assert.equal(call.owner, owner);
      assert.equal(call.method, "GET");
      if (call.path === "/v1/me/usage") return Response.json(usage);
      return data instanceof Response ? data : Response.json({ data });
    },
    track: (id, event) => events.push(id + "/" + event),
  };
  return { deps, calls, events };
}

test("require explicit approval, strict fields, valid filters and a bounded ranking before spending a call", async () => {
  const { deps, calls } = fixture();
  for (const req of [
    request({ ...approved, approved: false }), request({ ...approved, question: "anything" }),
    request({ ...approved, owner: "other" }), request({ ...approved, query: { ...query, limit: 26 } }),
    request({ ...approved, query: { ...query, order: "" } }), request({ ...approved, query: { ...query, value: "" } }),
    request({ ...approved, query: { ...query, path: "/other" } }), request({ ...approved, query: { ...query, table: "../" } }),
  ]) assert.equal((await workspacePost(req, deps)).status, 400);
  assert.equal((await workspacePost(request(approved, "cross-site"), deps)).status, 403);
  assert.equal((await workspacePost(request(approved, "same-origin", "text/plain"), deps)).status, 403);
  assert.deepEqual(calls, []);
});

test("refresh plan and remaining allowance before any data read, even for an already approved query", async () => {
  for (const tier of ["pro", "scale", "team", "commercial"]) {
    assert.equal(evidenceAccess({ ...account, tier }, owner), "available");
  }
  assert.equal(evidenceAccess({ ...account, quota: null }, owner), "available");
  for (const patch of [{ tier: "free" }, { tier: "plus" }, { tier: "internal" }, { owner: "other" },
    { used: -1 }, { metered: false }, { quota: undefined }, { used: 1000 }, { used: 1001 }]) {
    const { deps, calls, events } = fixture({ ...account, ...patch });
    const res = await workspacePost(request(approved), deps);
    assert.equal(res.status, (patch.used ?? 0) >= 1000 ? 429 : 403);
    assert.deepEqual(calls, ["/v1/me/usage"]);
    assert.deepEqual(events, []);
  }
});

test("use only edited query parameters, return a scoped answer and count the approved call once", async () => {
  const { deps, calls, events } = fixture();
  const edited = { ...query, limit: 2, value: "2024", descending: false };
  const result = await workspacePost(request({ ...approved, query: edited }), deps);
  assert.equal(result.status, 200);
  assert.match(result.headers.get("cache-control")!, /no-store/);
  assert.match((await result.json()).answer, /Lowest pts .* 12\. See source row 1\./);
  assert.deepEqual(calls, ["/v1/me/usage", "/v1/me/workspace/query/nba/player_stats?limit=2&season__eq=2024&order=pts"]);
  assert.deepEqual(events, [owner + "/query"]);
});

test("manual queries remain independent and never return paid answers", async () => {
  const { deps, calls } = fixture({ ...account, tier: "free" });
  const result = await workspacePost(request({ action: "query", ...query, limit: 250 }), deps);
  assert.equal(result.status, 200);
  assert.equal((await result.json()).answer, undefined);
  assert.deepEqual(calls, ["/v1/me/workspace/query/nba/player_stats?limit=250&season__eq=2025&order=-pts"]);
});

test("invalid upstream data, unavailable columns and exhausted live quota cannot produce answers", async () => {
  for (const data of [Array(6).fill({ pts: 5 }), [null], new Response(null, { status: 422 }), new Response(null, { status: 429 })]) {
    const { deps, events } = fixture(account, data);
    const result = await workspacePost(request(approved), deps);
    assert.equal(result.status, data instanceof Response ? data.status : 502);
    assert.equal((await result.json()).answer, undefined);
    assert.deepEqual(events, []);
  }
});
