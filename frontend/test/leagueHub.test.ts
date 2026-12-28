import test from "node:test";
import assert from "node:assert/strict";
import { sample } from "../lib/leagueImport.ts";
import { snapshot, combine } from "../lib/leagueHub.ts";
import { vault } from "../lib/leagueVault.ts";
const raw = {
  league: sample,
  label: "Standard",
  refreshed: "2025-01-10T00:00:00Z",
  pending: ["p1"],
  lines: [
    { player: "p1", position: "QB", stats: [{ stat: "pass_td", value: 2 }] },
  ],
};
const first = snapshot(raw);
const second = snapshot({
  ...raw,
  label: "Six",
  league: { ...sample, id: "two", scoring: [{ stat: "pass_td", points: 6 }] },
  pending: [],
});
test("overlap preserves scoring, decisions and remaining league after disconnect", () => {
  const rows = combine([first, second]).filter((r) => r.Player === "p1");
  assert.deepEqual(
    rows.map((r) => [r.Scoring, r.Projection, r.Leagues, r.Decision]),
    [
      ["Standard", 8, 2, "Pending"],
      ["Six", 12, 2, "—"],
    ],
  );
  assert.deepEqual(combine([second])[0], { ...rows[1], Leagues: 1 });
  const other = snapshot({ ...raw, league: { ...sample, sport: "nba" } });
  assert.ok(combine([first, other]).every((r) => r.Leagues === 1));
  assert.throws(() => snapshot({ ...raw, pending: ["unknown"] }));
  assert.throws(() =>
    snapshot({ ...raw, lines: [{ ...raw.lines[0], player: "other" }] }),
  );
});
test("connections require Developer on open and save and cannot cross account or token types", async () => {
  const secret = "b".repeat(48);
  const { token } = await vault(secret, "owner", { snapshot: first }, true);
  assert.ok(token);
  assert.deepEqual(
    (await vault(secret, "owner", { snapshot: token }, true)).snapshot,
    first,
  );
  await assert.rejects(vault(secret, "owner", { snapshot: first }));
  await assert.rejects(vault(secret, "owner", { snapshot: token }));
  await assert.rejects(vault(secret, "other", { snapshot: token }, true));
  await assert.rejects(vault(secret, "owner", token));
});
