import test from "node:test";
import assert from "node:assert/strict";
import { league, review, sample } from "../lib/leagueImport.ts";
import { vault } from "../lib/leagueVault.ts";
test("invalid team references and duplicate slots never replace a valid league", () => {
  assert.throws(() =>
    league.parse({ ...sample, teams: sample.teams.slice(0, 1) }),
  );
  assert.throws(() =>
    league.parse({ ...sample, roster: [...sample.roster, sample.roster[0]] }),
  );
  const r = review(sample, [
    { sport: "nfl", player: "p1", sdv: "1" },
    { sport: "nfl", player: "p1", sdv: "2" },
  ]);
  assert.deepEqual(
    r.map((x) => x.status),
    ["Ambiguous", "Unmatched"],
  );
  assert.equal(r[0].sdv, null);
});
test("owner-bound replay is one roster, with no access across accounts", async () => {
  const secret = "a".repeat(40);
  for (let i = 0; i < 2; i++) {
    const { token } = await vault(secret, "one", sample);
    assert.ok(token);
    assert.deepEqual((await vault(secret, "one", token)).league, sample);
    await assert.rejects(vault(secret, "two", token));
  }
});
