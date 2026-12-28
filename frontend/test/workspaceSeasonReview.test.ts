import { test } from "node:test";
import assert from "node:assert/strict";
import { diagnose, roll, seasonOf } from "../lib/seasonReview.ts";
import { reviewPost } from "../lib/rosterReview.ts";
import { firstQuery } from "../lib/firstProject.ts";
import type { WorkspaceDeps } from "../lib/workspace.ts";
const q = firstQuery(3);
test("seasonal drafts keep source intact, reject unsupported filters and preserve sorting", () => {
  const draft = roll(q, 2026);
  assert.deepEqual(draft, { ...q, value: "2026" });
  assert.equal(q.value, "2025");
  assert.equal(seasonOf({ ...q, operator: "gte" }), null);
  assert.throws(() => roll(q, 2025));
  assert.throws(() => roll({ ...q, column: "team_id" }, 2026));
});
test("use only approved coverage metadata, omit private filter values from alternatives", () => {
  const result = diagnose({ ...q, league: "nba", value: "2022" });
  assert.match(result.reason, /not verified/);
  assert.ok(result.years.includes(2025));
  assert.equal(
    diagnose({ ...q, league: "nba", value: "2025" }).alternative?.value,
    "2026",
  );
  assert.match(
    diagnose({ ...q, column: "game_date", value: "2025-02-31" }).reason,
    /valid calendar date/,
  );
  const empty = diagnose({
    ...q,
    table: "private",
    column: "athlete_id",
    value: "secret",
  });
  assert.deepEqual(empty.years, []);
  assert.ok(!JSON.stringify(empty).includes("secret"));
});
const request = {
  league: "mbb",
  match: "athlete_id",
  id: "5",
  from: 2025,
  to: 2026,
  conference: false,
};
const req = (body: unknown = request) =>
  new Request("https://example.org", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
const deps: WorkspaceDeps = {
  enabled: true,
  owner: async () => "owner",
  send: async (c) => {
    assert.equal(c.owner, "owner");
    if (c.path.endsWith("/usage"))
      return Response.json({ owner: "owner", tier: "plus", metered: true });
    if (c.path.endsWith("/tables"))
      return Response.json({ tables: ["rosters", "team_group_seasons"] });
    const url = new URL(c.path, "https://example.org");
    const season = Number(url.searchParams.get("season"));
    const team_id = Number(
      url.searchParams.get("team_id") ?? (season === 2025 ? 11 : 12),
    );
    const row = c.path.includes("team_group_seasons")
      ? {
          season,
          team_id,
          team_id_source: "espn",
          conference_id: season === 2025 ? 7 : 8,
          sources_agree: true,
        }
      : {
          season,
          team_id,
          athlete_id: 5,
          team_display_name: season === 2025 ? "North" : "West",
          private: "excluded",
        };
    return Response.json({ data: [row] });
  },
};
test("historical roster identifies a team switch and never leaks extra source fields", async () => {
  const res = await reviewPost(req(), deps);
  assert.equal(res.status, 200);
  assert.match(res.headers.get("cache-control")!, /no-store/);
  const data = await res.json();
  assert.equal(data.rows[0].Review, "Team changed");
  assert.doesNotMatch(JSON.stringify(data), /excluded/);
});
test("a renamed school keeps its ID and verified conference change", async () => {
  const data = await (
    await reviewPost(
      req({ ...request, match: "team_id", id: "11", conference: true }),
      deps,
    )
  ).json();
  assert.equal(data.rows[0].Review, "Team renamed");
  assert.equal(data.rows[0]["Prior conference"], 7);
  assert.equal(data.rows[0]["Current conference"], 8);
});
test("reject stale accounts, restricted catalogs and incomplete roster pages", async () => {
  assert.equal(
    (await reviewPost(req({ ...request, id: "other" }), deps)).status,
    400,
  );
  assert.equal(
    (await reviewPost(req(), { ...deps, owner: async () => undefined })).status,
    401,
  );
  assert.equal(
    (
      await reviewPost(req(), {
        ...deps,
        send: async () =>
          Response.json({ tier: "free", owner: "owner", metered: true }),
      })
    ).status,
    403,
  );
  const restricted = await reviewPost(req(), {
    ...deps,
    send: async (c) =>
      c.path.endsWith("/tables") ? Response.json({ tables: [] }) : deps.send(c),
  });
  assert.equal(restricted.status, 403);
  assert.doesNotMatch(await restricted.text(), /team_group|West|North/);
  const partial = await reviewPost(req(), {
    ...deps,
    send: async (c) =>
      c.path.includes("/query/")
        ? Response.json({ data: [], next: 1 })
        : deps.send(c),
  });
  assert.equal(partial.status, 422);
});
