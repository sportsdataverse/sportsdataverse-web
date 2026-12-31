import assert from "node:assert/strict";
import test from "node:test";
import { lookup, teamReport } from "../lib/publicLookup.ts";

const params = new URLSearchParams({ team: "Oklahoma City Thunder", exact: "1", season: "2025", opponent: "Indiana Pacers" });
test("margin groups partition all nine games and reconcile team net", () => {
  const { bands } = teamReport(lookup(params), params)!;
  assert.equal(bands.reduce((n,b) => n + b.games, 0), 9);
  assert.equal(bands.reduce((n,b) => n + b.net, 0), 46);
  for (const b of bands) {
    assert.equal(b.home + b.away, b.games);
    assert.equal(b.wins + b.losses + b.ties, b.games);
    assert.equal(b.without_band, (46 - b.net) / (9 - b.games));
  }
});
test("ties are scored and removing a sole band has no comparison", () => {
  const game = lookup(params)[0];
  const { bands } = teamReport([{ ...game, scores: [0, 0] }, { ...game, scores: undefined }], params)!;
  assert.equal(bands[0].ties, 1);
  assert.equal(bands[0].without_band, null);
  assert.equal(bands[0].band, "0–3");
});
