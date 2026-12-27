import test from "node:test";
import assert from "node:assert/strict";
import { scoutingPost } from "../lib/scoutingReport.ts";

const id = "4df1cc58-1f9e-4405-8bf4-710ad2b1743d";
const scope = { organization: "org", report: id, league: "mbb", season: 2025, teamId: "55" };
const players = ["PG", "SG", "SF", "PF", "C", "PG", "PF"].map((position, i) => ({
  id: String(i), name: "Player " + i, position, origin: i < 5 ? "roster" : "transfer",
  eligible: i !== 6, requested: 40, capacity: 40, observed: i === 5 ? null : 21,
  fit: i >= 5 ? 85 : null, salary: "never",
}));
const plan = { ...scope, version: "roster1", modelVersion: "fit1", approved: true, asOf: "2025-01-02", players };
const doc = {
  ...scope, id, owner: "a", role: "editor", active: true, expiresAt: "2099-01-01T00:00:00Z",
  note: "Private", revision: 5, opponent: "Blue", exportAllowed: true, planning: plan,
  lineups: { asOf: "2025-01-01", approved: true, rows: [] },
  transfer: { approved: true, team_id: "55", season: 2025, asOf: "2025-01-02", model_version: "fit1",
    transfers_in: 0, transfers_out: 0, pred_em_delta: 1 },
};
const base = ["0", "1", "2", "3", "4"];
const action = (active: string[]) => ({ action: "plan", revision: 5, input: { active, version: "roster1" } });
function call(body: object = { action: "read" }, grant: unknown = doc, features = ["transfer_portal", "transfer_fit"]) {
  return scoutingPost(new Request("https://site.test", { method: "POST", body: JSON.stringify({ id, ...body }),
    headers: { "sec-fetch-site": "same-origin", "content-type": "application/json" } }), {
    owner: async () => "a", enabled: true,
    store: { read: async () => grant, save: async () => false },
    send: async () => Response.json({ owner: "a", tier: "commercial", features }),
    versions: { mbb: "fit1" },
  });
}

test("roster alternatives rebalance capped minutes and preserve the approved baseline", async () => {
  const before = (await (await call()).json()).planning;
  assert.equal(before.baseline.continuity, 100);
  assert.doesNotMatch(JSON.stringify(before), /never|Player 6/);
  const next = await (await call(action([...base,"5"]))).json();
  assert.equal(next.rows[0]["Projected MPG"], 20);
  assert.equal(next.rows[5]["Transfer fit"], 85);
  assert.equal(next.needs[0]["Over budget"], 40);
  assert.equal(next.continuity, 90);
  assert.equal((await (await call(action(base.slice(1)))).json()).unassigned, 40);
  assert.deepEqual((await (await call()).json()).planning, before);
  assert.equal((await call(action([...base, "6"]))).status, 404);
  assert.equal((await call(action([...base, "1"]))).status, 404);
});

test("editor only actions and private notes require current membership, scope and model", async () => {
  for (const change of [{ organization: "different" }, { season: 2026 }, { approved: false },
    { modelVersion: "changed" }, { asOf: "2099-01-01" }, { players: [...players, players[0]] }]) {
    const grant = { ...doc, planning: { ...plan, ...change } };
    const report = await (await call(undefined, grant)).json();
    assert.equal(report.planning, null);
    assert.equal(report.note, null);
    assert.equal((await call(action(base), grant)).status, 404);
  }
  assert.equal((await call(action(base), doc, ["transfer_portal"])).status, 404);
  assert.equal((await call(action(base), { ...doc, role: "viewer" })).status, 404);
  assert.equal((await call(action(base), null)).status, 404);
  assert.equal((await call({ action: "export" })).status, 404);
});

test("program rankings disclose dated components without unapproved fields or fabricated minutes", async () => {
  const program = { name: "West", position: "PG", openings: 1, estimatedMinutes: 25, level: 3,
    transfers: 4, seasons: 2, valuation: "never disclose" };
  const fit = { approved: true, asOf: "2025-01-01", athlete: "5", preferredLevel: 3,
    programs: [{ ...program, name: "North", openings: 0 }, program] };
  const data = { ...doc, role: "viewer", planning: { ...plan, fits: [fit] } };
  const report = await (await call(undefined, data)).json();
  const [match] = report.planning.fits;
  assert.equal(match.observed, null);
  assert.equal(match.rows[0].Program, "West");
  assert.equal(match.rows[0].Score, 80);
  assert.match(match.rows[0].Explanation, /10 history/);
  assert.equal(match.asOf, fit.asOf);
  assert.equal(report.editable, false);
  assert.doesNotMatch(JSON.stringify(report), /never disclose/);
  assert.equal((await (await call(undefined, data, ["transfer_portal"])).json()).planning, null);
  fit.approved = false;
  assert.equal((await (await call(undefined, data)).json()).planning, null);
});

test("eligible five-player units reconcile regulation minutes and compare only with final results", async () => {
  const six = [...players, { ...players[0], id: "7", name: "Reserve", capacity: 25 }];
  const rotation = {
    approved: true,
    units: [{ players: base, minutes: 30 }, { players: ["7", ...base.slice(1)], minutes: 10 }],
    completed: { approved: true, final: true, game: "g1", asOf: "2025-01-01",
      minutes: [...base, "7"].map(player => ({ player, value: player === "0" ? 22 : player === "7" ? 18 : 40 })) },
  };
  const grant = { ...doc, planning: { ...plan, players: six, rotation } };
  const rotate = (minutes: number[]) => ({ action: "rotate", revision: 5, input: { version: plan.version, minutes } });
  const result = await (await call(rotate([20,20]), grant)).json();
  assert.equal(result[0].Planned, 20);
  assert.equal(result[0].Final, 22);
  assert.equal(result[0]["Final − planned"], 2);
  const viewer = { ...grant, role: "viewer" };
  assert.equal((await (await call(undefined, viewer)).json()).planning.rotation.rows[0].Planned, 30);
  assert.equal((await call(rotate([20,20]), viewer)).status, 404);
  assert.equal((await call(rotate([20,20]), null)).status, 404);
  assert.equal((await call(rotate([20,25]), grant)).status, 422);
  assert.equal((await call(rotate([10,30]), grant)).status, 422);
  assert.equal((await call({ ...rotate([20,20]), revision: 4 }, grant)).status, 404);
  rotation.completed.minutes[0].value = 40;
  assert.equal((await (await call(undefined, grant)).json()).planning, null);
  rotation.completed.minutes[0].value = 22;
  rotation.completed.final = false;
  assert.equal((await (await call(undefined, grant)).json()).planning, null);
  rotation.completed.final = true;
  rotation.units[1].players[0] = "6";
  assert.equal((await (await call(undefined, grant)).json()).planning, null);
});
