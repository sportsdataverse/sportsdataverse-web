import assert from "node:assert/strict";
import test from "node:test";
import { liveCap } from "../lib/liveAccess.ts";
import { replayIds, replayGames } from "../lib/replayGames.ts";
import { configuredFeed, upstream, type VerifiedFeed } from "../lib/liveSource.ts";
import { liveGet } from "../lib/liveStream.ts";
import { timeline, type Play } from "../lib/liveTimeline.ts";

const owner = "account-1";
const usage = { owner, metered: true, tier: "team", features: ["graphql","live","live_feed"] };
const request = (query = "mode=demo", cursor = "", signal?: AbortSignal, site = "same-origin") =>
  new Request("https://web.example/api/account/live?" + query, {
    headers: { accept: "text/event-stream", "sec-fetch-site": site, "last-event-id": cursor }, signal,
  });

function setup(account = { ...usage, max_streams: 1 }) {
  let open = 0;
  let released = 0;
  const deps: Parameters<typeof liveGet>[1] = {
    enabled: true, owner: async () => owner, fixtureDelay: 0,
    send: async call => {
      assert.equal(call.owner, owner);
      assert.equal(call.path, "/v1/me/usage");
      return Response.json(account);
    },
    reserve: async (id, cap) => {
      assert.equal(id, owner);
      if (open >= cap) return null;
      return { count: ++open, release: async () => { open--; released++; } };
    },
  };
  return { deps, counts: () => [open, released] };
}

test("only verified, metered Live and Enterprise owners get an account stream cap", () => {
  assert.equal(liveCap(usage, owner), 4);
  assert.equal(liveCap({ ...usage, tier: "commercial" }, owner), 16);
  assert.equal(liveCap({ ...usage, max_streams: 100 }, owner), 4);
  assert.equal(liveCap({ ...usage, max_streams: 2 }, owner), 2);
  for (const patch of [{ owner: "other" }, { metered: false }, { tier: "scale" }, { tier: "internal" },
    { features: ["live"] }, { features: ["live_feed"] }, { max_streams: -1 }, { max_streams: 0 }]) {
    assert.equal(liveCap({ ...usage, ...patch }, owner), 0);
  }
});

test("every connection repeats session and usage checks, no arbitrary game or stream URL", async () => {
  const { deps, counts } = setup();
  assert.equal(configuredFeed(), undefined);
  assert.equal((await liveGet(request(), { ...deps, enabled: false })).status, 404);
  assert.equal((await liveGet(request(), { ...deps, owner: async () => undefined })).status, 401);
  assert.equal((await liveGet(request(undefined, "", undefined, "cross-site"), deps)).status, 403);
  assert.equal((await liveGet(request("mode=demo&owner=other"), deps)).status, 400);
  assert.equal((await liveGet(request("mode=feed&league=nba&game=1&url=https://other.example"), deps)).status, 400);
  assert.equal((await liveGet(request("mode=feed&league=nba&game=1"), deps)).status, 404);
  assert.equal((await liveGet(request(undefined, "bad id"), deps)).status, 400);
  const downgraded = { ...deps, send: async () => Response.json({ ...usage, tier: "scale" }) };
  assert.equal((await liveGet(request(undefined, "2"), downgraded)).status, 403);
  assert.deepEqual(counts(), [0, 0]);
});

test("rehearsal drops, resumes, deduplicates and corrects a play in place", async () => {
  const { deps, counts } = setup();
  const first = await liveGet(request(), deps);
  assert.match(first.headers.get("cache-control")!, /no-store/);
  const a = await first.text();
  assert.match(a, /id: 2\n/);
  assert.doesNotMatch(a, /complete/);
  assert.deepEqual(counts(), [0, 1]);
  const b = await (await liveGet(request(undefined, "2"), deps)).text();
  assert.match(b, /id: 2\n/);
  assert.match(b, /complete/);
  let plays: Play[] = [];
  for (const line of (a + b).split("\n")) {
    if (!line.startsWith("data: ")) continue;
    const data = JSON.parse(line.slice(6));
    if (data.type === "update") plays = timeline(plays, data.frame);
  }
  assert.deepEqual(plays.map(p => p.order), [1, 2, 3, 4]);
  assert.equal(plays[0].revision, 1);
  assert.match(plays[0].text, /three points/);
  assert.deepEqual(timeline(plays, { cursor: "old", plays: [{ ...plays[0], revision: 0 }] }), plays);
  assert.deepEqual(timeline(plays, { cursor: "reset", reset: true, plays: [] }), []);
  assert.deepEqual(counts(), [0, 2]);
});

test("the account cap blocks concurrent streams and disconnect releases exactly one reservation", async () => {
  const { deps, counts } = setup();
  deps.fixtureDelay = 10000;
  const requestAbort = new AbortController();
  const a = await liveGet(request(undefined, "", requestAbort.signal), deps);
  const b = await liveGet(request(), deps);
  assert.match(await b.text(), /"type":"limit"/);
  assert.deepEqual(counts(), [1, 0]);
  requestAbort.abort();
  await a.text();
  assert.deepEqual(counts(), [0, 1]);
  const c = await liveGet(request(), deps);
  assert.deepEqual(counts(), [1, 1]);
  await c.body!.cancel();
  assert.deepEqual(counts(), [0, 2]);
});

test("four independent games consume all four slots and one cancelled game leaves three intact", async () => {
  const { deps, counts } = setup({ ...usage, max_streams: 4 });
  deps.fixtureDelay = 0;
  assert.equal((await liveGet(request("mode=demo&replay=other"), deps)).status, 400);
  const feeds = await Promise.all(replayIds.map(id => liveGet(request("mode=demo&replay=" + id),
    id === "hill" ? { ...deps, fixtureDelay: 10000 } : deps)));
  assert.deepEqual(counts(), [4, 0]);
  assert.match(await (await liveGet(request(), deps)).text(), /"type":"limit"/);
  const slow = feeds.pop()!;
  const others = await Promise.all(feeds.map(r => r.text()));
  others.forEach((text, i) => {
    const [team, , clock] = replayGames[replayIds[i]];
    assert.ok(text.includes(team) && text.includes(clock));
    assert.match(text, /id: 2/);
  });
  assert.deepEqual(counts(), [1, 3]);
  await slow.body!.cancel();
  assert.deepEqual(counts(), [0, 4]);
});

test("an enabled adapter constrains league, origin, authentication and response format", async () => {
  const game = { mode: "feed", league: "nba", game: "1" } as const;
  const connection = { owner, cursor: "42", signal: new AbortController().signal };
  let auth = 0;
  const feed: VerifiedFeed = {
    leagues: ["nba"], path: () => "/example",
    authorize: async id => { auth++; assert.equal(id, owner); return new Headers({ Authorization: "fixture" }); },
    decode: async function* () { yield { cursor: "43", plays: [] }; },
  };
  const base = "https://api.example";
  const mock: typeof fetch = async (url, init) => {
    assert.equal(String(url), base + "/example");
    assert.equal(init?.redirect, "error");
    const h = new Headers(init?.headers);
    assert.equal(h.get("authorization"), "fixture");
    assert.equal(h.get("last-event-id"), "42");
    return new Response("fixture", { headers: { "Content-Type": "text/event-stream" } });
  };
  for (const patch of [{ leagues: [] }, { path: () => "//other.example" }]) {
    await assert.rejects(upstream({ ...feed, ...patch }, game, connection, mock, base).next(), /Unverified/);
  }
  assert.equal(auth, 0);
  await assert.rejects(upstream(feed, game, connection, async () => Response.json({}), base).next(), /unavailable/);
  const stream = upstream(feed, game, connection, mock, base);
  assert.deepEqual((await stream.next()).value, { cursor: "43", plays: [] });
  assert.ok((await stream.next()).done);
});
