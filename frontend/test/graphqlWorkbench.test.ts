import test from "node:test";
import assert from "node:assert/strict";
import { documentFor, operation, variablesFor, type Example } from "../lib/graphqlExamples.ts";
import { graphAccess, graphqlPost } from "../lib/graphqlWorkbench.ts";

const owner = "gh:123";
const key = "sdv_" + "a".repeat(43);
const usage = (tier = "scale") => ({ owner, tier, metered: true, features: ["graphql", "live", "live_feed"] });
const body = (kind: Example = "playerSeasons") => ({
  kind, query: documentFor(kind, undefined, "123"), variables: JSON.parse(variablesFor(kind)),
});
function request(payload: unknown, signal?: AbortSignal) {
  return new Request("https://site.example/api/account/graphql", {
    method: "POST", signal,
    headers: { "content-type": "application/json", "sec-fetch-site": "same-origin", authorization: "Bearer " + key },
    body: JSON.stringify(payload),
  });
}
function setup(tier = "scale", response = Response.json({})) {
  let reserved = 0, released = 0;
  const calls: { url: string; init?: RequestInit }[] = [];
  const deps: Parameters<typeof graphqlPost>[1] = {
    enabled: true, owner: async () => owner, flags: { queries: true, live: true },
    send: async call => {
      assert.equal(call.path, "/v1/me/usage");
      assert.equal(call.owner, owner);
      return Response.json(usage(tier));
    },
    fetch: async (input, init) => {
      const url = String(input);
      calls.push({ url, init });
      if (url.endsWith("/me/usage")) return Response.json(usage(tier));
      return response;
    },
    reserve: async (id, cap) => {
      assert.equal(id, owner);
      assert.equal(cap, tier === "commercial" ? 16 : 4);
      reserved++;
      return { count: 1, release: async () => { released++; } };
    },
  };
  return { calls, deps, leases: () => ({ reserved, released }) };
}

test("rebuilds only supported fields and estimates count and page charges", () => {
  for (const example of ["playerSeasons", "teamSeasons", "snapshot", "subscription"] as const) {
    assert.equal(operation(body(example))?.units, 1);
  }
  const p = body();
  p.variables.count = true;
  p.query = documentFor(p.kind, ["season", "playerName"]);
  assert.equal(operation(p)?.units, 2);
  for (const first of [0, -1, 101, 0.5, "5"]) {
    assert.equal(operation({ ...p, variables: { ...p.variables, first } }), null);
  }
  for (const query of [
    p.query + " subscription { liveGame { __typename } }",
    p.query.replace("playerSeasons", "other: liveGame"),
    p.query.replace("season playerName", "season ...Live"),
    p.query.replace("season playerName", "playerName liveGame"),
    p.query.replace("season playerName", "playerName playerName"),
    p.query.replace("query", "mutation"),
    p.query.replace("season playerName", "pfrScore"),
    documentFor("subscription", undefined, "123"),
  ]) assert.equal(operation({ ...p, query }), null);
  assert.equal(operation({ ...p, variables: { ...p.variables, subscription: true } }), null);
  assert.equal(operation({ ...p, url: "https://other.example" }), null);
});

test("fails closed on bad owner, flags, plan, malformed features and foreign requests", async () => {
  for (const tier of ["free", "academic", "plus", "pro", "internal", "unknown"]) {
    const { deps, calls } = setup(tier);
    assert.equal((await graphqlPost(request(body()), deps)).status, 403);
    assert.equal(calls.length, 0);
  }
  for (const invalid of [{ owner: "gh:456" }, { features: "graphql" }, { features: ["live"] }, { metered: false }]) {
    assert.equal(graphAccess({ ...usage(), ...invalid }, owner), null);
  }
  const { deps, calls } = setup();
  assert.equal((await graphqlPost(request(body()), { ...deps, enabled: false })).status, 404);
  assert.equal((await graphqlPost(request(body()), { ...deps, owner: async () => undefined })).status, 401);
  const req = request(body());
  req.headers.delete("sec-fetch-site");
  assert.equal((await graphqlPost(req, deps)).status, 403);
  req.headers.set("sec-fetch-site", "same-origin");
  req.headers.delete("authorization");
  assert.equal((await graphqlPost(req, deps)).status, 401);
  deps.flags.queries = false;
  assert.equal((await graphqlPost(request(body()), deps)).status, 404);
  assert.equal(calls.length, 0);
});

test("Scale can run historical queries using only a verified own key", async () => {
  const row = { season: 2025, playerName: "Taylor" };
  const { calls, deps } = setup("scale", Response.json({ data: { playerSeasons: { nodes: [row] } } }));
  const p = { ...body(), query: documentFor("playerSeasons", ["season", "playerName"]) };
  const res = await graphqlPost(request(p), deps);
  assert.deepEqual(await res.json(), { rows: [row] });
  assert.match(res.headers.get("cache-control")!, /no-store/);
  assert.deepEqual(calls.map(c => c.url), ["https://data.sportsdataverse.org/v1/me/usage", "https://data.sportsdataverse.org/v1/graphql"]);
  for (const { init } of calls) {
    assert.equal(init?.redirect, "error");
    assert.equal(init?.cache, "no-store");
    const headers = new Headers(init?.headers);
    assert.equal(headers.get("Authorization"), "Bearer " + key);
    assert.equal(headers.has("X-SDV-Proxy-Key"), false);
    assert.equal(headers.has("X-SDV-Owner"), false);
  }
  assert.deepEqual(JSON.parse(String(calls[1].init?.body)), { query: p.query, variables: p.variables });
  for (const change of [{ owner: "gh:456" }, { tier: "team" }, { features: [] }]) {
    let checks = 0;
    assert.equal((await graphqlPost(request(p), { ...deps, fetch: async () => {
      checks++;
      return Response.json({ ...usage(), ...change });
    } })).status, 403);
    assert.equal(checks, 1);
  }
});

test("rejects partial data and reports budget errors without credentials", async () => {
  for (const status of [200, 400]) {
    const { deps } = setup("scale", Response.json({
      errors: [{ message: "Row budget exceeded for " + key }], data: { other: "private" },
    }, { status }));
    const res = await graphqlPost(request(body()), deps);
    assert.equal(res.status, 422);
    const text = await res.text();
    assert.match(text, /Row budget exceeded/);
    assert.ok(!text.includes(key) && !text.includes("private"));
  }
});

test("live access needs both flags, an eligible plan and live features", async () => {
  for (const kind of ["snapshot", "subscription"] as const) {
    const { deps, calls, leases } = setup();
    assert.equal((await graphqlPost(request(body(kind)), deps)).status, 403);
    deps.flags.live = false;
    assert.equal((await graphqlPost(request(body(kind)), deps)).status, 404);
    assert.equal(calls.length, 0);
    assert.equal(leases().reserved, 0);
  }
  for (const features of [["graphql"], ["graphql", "live"], ["graphql", "live_feed"]]) {
    assert.equal(graphAccess({ ...usage("commercial"), features }, owner)?.cap, 0);
  }
  const { deps, leases } = setup("team", Response.json({ data: { liveGame: { __typename: "LiveGame" } } }));
  assert.deepEqual(await (await graphqlPost(request(body("snapshot")), deps)).json(), { type: "LiveGame" });
  assert.equal(leases().reserved, 0);
  deps.reserve = async () => null;
  assert.equal((await graphqlPost(request(body("subscription")), deps)).status, 429);
});

test("manual Stop, disconnect and upstream complete close the stream and release once", async () => {
  for (const mode of ["stop", "cancel", "complete"]) {
    const abort = new AbortController();
    let cancelled = false;
    const stream = new ReadableStream({
      start(c) {
        const encode = (s: string) => c.enqueue(new TextEncoder().encode(s));
        encode(": keepalive\r\n\r\nevent: ne");
        encode('xt\r\ndata: {"data":{"liveGame":{"__typename":"LiveGame"}}}\r\n\r\n');
        if (mode === "complete") encode("event: complete\n\n");
      },
      cancel() { cancelled = true; },
    });
    const { deps, calls, leases } = setup("commercial", new Response(stream, { headers: { "Content-Type": "text/event-stream" } }));
    const res = await graphqlPost(request(body("subscription"), abort.signal), deps);
    assert.equal(new Headers(calls[1].init?.headers).get("Accept"), "text/event-stream");
    const reader = res.body!.getReader();
    assert.deepEqual(JSON.parse(new TextDecoder().decode((await reader.read()).value)), { type: "LiveGame" });
    if (mode === "stop") abort.abort();
    if (mode === "cancel") await reader.cancel();
    assert.ok((await reader.read()).done);
    assert.ok(cancelled);
    assert.ok(calls[1].init?.signal?.aborted);
    assert.deepEqual(leases(), { reserved: 1, released: 1 });
  }
});

test("releases a subscription slot on refusal and malformed event data", async () => {
  for (const reply of [Response.json({}, { status: 403 }),
    new Response("event: next\ndata: " + key + "\n\n", { headers: { "content-type": "text/event-stream" } })]) {
    const { deps, leases } = setup("team", reply);
    const response = await graphqlPost(request(body("subscription")), deps);
    assert.ok(!(await response.text()).includes(key));
    assert.deepEqual(leases(), { reserved: 1, released: 1 });
  }
});

test("rejects missing fields, oversized pages, credential reflection and mixed responses", async () => {
  const p = { ...body(), query: documentFor("playerSeasons", ["playerName"]) };
  p.variables.first = 1;
  for (const nodes of [[{ unrequested: 1 }], [{ playerName: "A" }, { playerName: "B" }], [{ playerName: key }]]) {
    const { deps } = setup("scale", Response.json({ data: { playerSeasons: { nodes } } }));
    const response = await graphqlPost(request(p), deps);
    assert.equal(response.status, 422);
    assert.ok(!(await response.text()).includes(key));
  }
  const { deps } = setup("scale", Response.json({ detail: "Query cost exceeded" }, { status: 400 }));
  assert.deepEqual(await (await graphqlPost(request(p), deps)).json(), { message: "Query cost exceeded" });
});

test("an abort or network failure after reservation cannot strand a stream slot", async () => {
  for (const mode of ["abort", "failure"]) {
    const { deps, leases, calls } = setup("team");
    const abort = new AbortController();
    const reserve = deps.reserve;
    deps.reserve = async (owner, cap) => {
      const slot = await reserve(owner, cap);
      if (mode === "abort") abort.abort();
      return slot;
    };
    const send = deps.fetch;
    deps.fetch = async (input, options) => {
      if (String(input).endsWith("/graphql")) throw new Error(key);
      return send(input, options);
    };
    const response = await graphqlPost(request(body("subscription"), abort.signal), deps);
    assert.equal(response.status, 503);
    assert.ok(!(await response.text()).includes(key));
    assert.equal(calls.length, 1);
    assert.deepEqual(leases(), { reserved: 1, released: 1 });
  }
});
