import assert from "node:assert/strict";
import test from "node:test";
import { readSettings, settingsFile } from "../lib/history/settings.ts";
import { historyPost } from "../lib/history/index.ts";
import { catalog } from "../lib/history/catalog.ts";

function sample(name: string) {
  return Object.fromEntries(Object.entries(catalog[name].fields).map(([k, f]) => [k, f.initial ?? f.options?.[0] ?? ""]));
}

function report(name: string, params: Record<string, string>, tier = "plus", labs = true) {
  return historyPost(new Request("https://example.test", { method: "POST", body: JSON.stringify({ name, params }) }),
    { enabled: true, owner: async () => "gh:42", send: async call => {
      assert.equal(call.path, "/v1/me/usage");
      return Response.json({ owner: call.owner, tier, metered: true, features: tier === "pro" ? ["bulk_export"] : [] });
    } }, false, labs);
}

async function results(name: string, params: Record<string, string>, tier = "plus") {
  const res = await report(name, params, tier);
  assert.equal(res.status, 200);
  assert.match(res.headers.get("Cache-Control")!, /no-store/);
  return (await res.json()).panels;
}

test("sports lab reports require explicit enablement and a current paid account", async () => {
  const form = sample("drives");
  assert.equal((await report("drives", form, "plus", false)).status, 404);
  assert.equal((await report("drives", form, "free")).status, 403);
  assert.equal((await report("drives", { ...form, dataset: "{" })).status, 422);
});

test("completed drives use the first ordered snap and preserve period transitions", async () => {
  const form = sample("drives");
  const data = JSON.parse(form.dataset);
  data[0].snaps.reverse();
  form.dataset = JSON.stringify(data);
  const [panel] = await results("drives", { ...form, maxYards: "20", minYards: "20" });
  assert.equal(panel.rows.length, 1);
  assert.equal(panel.rows[0].Period, 1);
  assert.match(panel.sequences[0].plays[0], /Holding/);
  assert.match(panel.sequences[0].plays[1], /P2/);
  const [extra] = await results("drives", { ...form, period: "5" });
  assert.equal(extra.rows[0].Period, 5);
  data[0].complete = false;
  const [subset] = await results("drives", { ...form, offense: "Harbor", dataset: JSON.stringify(data) });
  assert.equal(subset.rows.length, 0);
  data.push(data[0]);
  assert.equal((await report("drives", { ...form, dataset: JSON.stringify(data) })).status, 422);
});

test("tendencies recompute the classified denominator after filters", async () => {
  const form = sample("tendencies");
  const [total, by] = await results("tendencies", form);
  assert.deepEqual(total.rows[0], { Snaps: 12, Classified: 10, Dropbacks: 6, Runs: 4, Unclassified: 2, "Pass %": 60 });
  assert.equal(by.rows.length, 2);
  const [filtered] = await results("tendencies", { ...form, personnel: "11" });
  assert.equal(filtered.rows[0]["Pass %"], 20);
  assert.equal(filtered.rows[0].Classified, 5);
  const [empty] = await results("tendencies", { ...form, down: "4" });
  assert.equal(empty.rows[0]["Pass %"], null);
  const [unknown] = await results("tendencies", { ...form, dataset: JSON.stringify(JSON.parse(form.dataset).slice(-2)) });
  assert.equal(unknown.rows[0]["Pass %"], null);
  assert.equal(unknown.rows[0].Unclassified, 2);
});

test("championship paths enumerate, save and restore a versioned season", async () => {
  const form = sample("championship");
  assert.equal((await report("championship", form)).status, 403);
  const [all] = await results("championship", form, "pro");
  assert.equal(all.rows.length, 8);
  assert.ok(all.rows.some((r: { Unresolved: string }) => r.Unresolved !== "None"));
  const config = JSON.parse(all.scenario);
  config.games[3].result = "Bay";
  const [fixed] = await results("championship", { dataset: JSON.stringify(config) }, "pro");
  assert.equal(fixed.rows.length, 4);
  const [restored] = await results("championship", { dataset: fixed.scenario }, "pro");
  assert.deepEqual(restored, fixed);
  assert.match(restored.title, /2025 · round-robin-v1/);
  config.rules = "unknown";
  assert.equal((await report("championship", { dataset: JSON.stringify(config) }, "pro")).status, 400);
});

test("two tied teams play head to head for the last berth", async () => {
  const config = JSON.parse(sample("championship").dataset);
  // Bay wins four. Vale and Glen both win two. Vale beat Glen despite sorting last.
  config.games = [
    ["Bay", "Glen"], ["Bay", "Vale"], ["Bay", "Hill"], ["Bay", "Lake"],
    ["Vale", "Glen"], ["Vale", "Hill"], ["Glen", "Hill"], ["Glen", "Lake"],
    ["Hill", "Lake"], ["Lake", "Vale"],
  ].map(([a,b]) => ({ a, b, result: a }));
  const [complete] = await results("championship", { dataset: JSON.stringify(config) }, "pro");
  assert.equal(complete.rows[0].Qualified, "Bay, Vale");
});

test("shot quality uses identical samples and normalizes opposite baskets", async () => {
  const form = sample("quality");
  const [totals, court] = await results("quality", form);
  assert.match(totals.title, /example-v1/);
  assert.deepEqual(totals.rows[0], { Attempts: 4, Observed: 1.5, Expected: 1.2, Difference: 0.3,
    Located: 3, Missing: 1, "Coverage %": 75 });
  assert.equal(court.rows.length, 2);
  assert.equal(court.court[0].Attempts, 2);
  assert.equal(court.rows[0].Expected, 1.05);
  const data = JSON.parse(form.dataset);
  data[0].probability = 1.1;
  assert.equal((await report("quality", { ...form, dataset: JSON.stringify(data) })).status, 400);
});

test("possession chains reconcile rebounds, a three-point play and final scores", async () => {
  const form = sample("possessions");
  const [timeline] = await results("possessions", form);
  assert.deepEqual(timeline.rows.map((r: { Offense: string; Points: number }) => [r.Offense, r.Points]),
    [["Bay", 3], ["Hill", 0], ["Bay", 0], ["Hill", 2]]);
  assert.match(timeline.sequences[0].plays[1], /b · Bay · Offensive rebound/);
  assert.match(timeline.sequences[1].plays[1], /g · Bay · Defensive rebound/);
  assert.equal(timeline.rows[3].Score, "3–2");
  const data = JSON.parse(form.dataset);
  data.score[0] = 4;
  assert.equal((await report("possessions", { dataset: JSON.stringify(data) })).status, 422);
  data.final = false;
  assert.equal((await report("possessions", { dataset: JSON.stringify(data) })).status, 400);
});

test("game similarity excludes the reference and never ranks by eventual results", async () => {
  const form = sample("similarGames");
  const [first] = await results("similarGames", form);
  const order = (rows: { Game: string }[]) => rows.map(r => r.Game);
  assert.deepEqual(order(first.rows), ["G3", "G2", "G4"]);
  assert.equal(first.rows[0].Distance, 0);
  const games = JSON.parse(form.dataset).reverse();
  games[0].outcome = "win";
  games[1].outcome = "loss";
  form.dataset = JSON.stringify(games);
  const [reordered] = await results("similarGames", form);
  assert.deepEqual(order(reordered.rows), order(first.rows));
  const [marginOnly] = await results("similarGames", { ...form, clockWeight: "0", fieldWeight: "0" });
  assert.deepEqual(order(marginOnly.rows), ["G2", "G3", "G4"]);
  games[0].league = "CFB";
  assert.equal((await report("similarGames", { ...form, dataset: JSON.stringify(games) })).status, 422);
});

test("fantasy presets change the best same-position lineup and preserve zero projections", async () => {
  const form = sample("fantasy");
  const [standard] = await results("fantasy", form);
  assert.equal(standard.rows[0].Starters, 23.5);
  assert.equal(standard.rows[0]["Best available"], 26.5);
  const [ppr, players] = await results("fantasy", { ...form, preset: "PPR", passingTD: "6" });
  assert.equal(ppr.rows[0]["Best available"], 33.5);
  assert.equal(players.rows[1].Receptions, 6);
  assert.equal(players.rows[1].Suggested, true);
  const data = JSON.parse(form.dataset);
  data[1].catches = null;
  data[2].scrimmage = 0;
  data[2].touchdowns = 0;
  const [missing, detail] = await results("fantasy", { ...form, dataset: JSON.stringify(data) });
  assert.equal(missing.rows[0].Starters, null);
  assert.equal(detail.rows[1].Projection, "Missing");
  assert.equal(detail.rows[2].Points, 0);
  assert.equal(missing.rows[0]["Best available"], 16);
});

test("travel uses elapsed time across daylight saving and keeps neutral venues", async () => {
  const form = sample("travel");
  const [result] = await results("travel", form);
  const second = result.rows[1];
  assert.equal(second.Game, "G2");
  assert.equal(second["Hours between tips"], 23);
  assert.equal(second["Rest hours"], 21);
  assert.equal(second["Local tip"], "2025-03-09 19:00");
  assert.equal(second["Back-to-back"], true);
  assert.equal(second.Venue, "Neutral");
  assert.ok(second["Travel km"] > 295 && second["Travel km"] < 320);
  const data = JSON.parse(form.dataset);
  data[1].location = null;
  const [missing] = await results("travel", { ...form, dataset: JSON.stringify(data) });
  assert.equal(missing.rows[1]["Travel km"], null);
  assert.equal(missing.rows[2]["Travel km"], null);
});

test("postponements recalculate both itinerary legs and reject invalid zones", async () => {
  const form = sample("travel");
  const data = JSON.parse(form.dataset);
  data[2].replacement = "2025-03-09T14:00:00Z";
  const [moved] = await results("travel", { ...form, dataset: JSON.stringify(data) });
  assert.equal(moved.rows[1].Game, "G3");
  assert.equal(moved.rows[2]["Hours between tips"], 9);
  assert.equal(moved.rows[2]["Rest hours"], null);
  assert.ok(moved.rows[2]["Travel km"] > 1000);
  data[2].replacement = null;
  const [pending] = await results("travel", { ...form, dataset: JSON.stringify(data) });
  assert.equal(pending.rows.length, 2);
  assert.equal(pending.rows[1]["Rest hours"], 21);
  data[0].zone = "Missing/Zone";
  assert.equal((await report("travel", { ...form, dataset: JSON.stringify(data) })).status, 422);
});

test("résumé edits update venue group boundaries and records without changing the original", async () => {
  const form = sample("resume");
  assert.equal((await report("resume", form)).status, 403);
  const [summary, groups, games] = await results("resume", form, "pro");
  const [original, revised] = summary.rows;
  assert.equal(revised.Played, original.Played);
  assert.equal(revised.Wins, original.Wins + 1);
  assert.equal(revised.Losses, original.Losses - 1);
  assert.equal(revised["Mean opponent rank in wins"], 85);
  assert.equal(groups.rows[1].Wins, 1);
  assert.equal(games.rows[0]["Original group"], 2);
  assert.equal(games.rows[0].Group, 1);
  const [reset] = await results("resume", { ...form, changes: "[]" }, "pro");
  assert.deepEqual(reset.rows[1], { ...original, Record: "Scenario" });
  assert.equal((await report("resume", { ...form, changes: '[{"game":"missing","venue":"Home"}]' }, "pro")).status, 422);
});

test("holdout backtests retain only as-of estimates and align baseline metrics", async () => {
  const form = sample("backtest");
  assert.equal((await report("backtest", form)).status, 403);
  assert.equal((await report("backtest", { ...form, trained: "2025" }, "pro")).status, 422);
  const [metrics, bins] = await results("backtest", form, "pro");
  const [model, baseline] = metrics.rows;
  assert.equal(model.MAE, 0.3);
  assert.equal(model.RMSE, 0.316);
  assert.equal(model.Brier, 0.1);
  assert.equal(model["Log loss"], 0.367);
  assert.equal(model["Covered %"], 50);
  assert.equal(baseline.Brier, 0.25);
  assert.equal(bins.rows[8]["Observed %"], 100);
  const [empty] = await results("backtest", { ...form, season: "2026" }, "pro");
  assert.equal(empty.rows[0].MAE, null);
  assert.match(empty.note, /No eligible/);
  const [scores] = await results("backtest", { ...form, target: "Score", opponent: "Bay" }, "pro");
  assert.equal(scores.rows[0].Sample, 1);
  assert.equal(scores.rows[0].Brier, null);
});

test("power settings round-trip privately and expose each weighted component", async () => {
  const form = sample("power");
  const saved = settingsFile("power", catalog.power, form);
  assert.ok(!saved.includes("Bay"));
  assert.equal(readSettings("other", catalog.power, saved), null);
  const restored = readSettings("power", catalog.power, saved)!;
  const [first] = await results("power", form);
  assert.deepEqual(await results("power", { ...restored, dataset: form.dataset }), [first]);
  const [modified] = await results("power", { ...form, schedule: "0" });
  assert.equal(modified.rows[0].Schedule, 0);
  assert.notEqual(first.rows[0].Change, modified.rows[0].Change);
  const dataset = JSON.parse(form.dataset);
  const tie = JSON.stringify([{ ...dataset[0], team: "Z" }, dataset[0]]);
  const [tied] = await results("power", { ...form, dataset: tie });
  assert.equal(tied.rows[0].Team, "Bay");
  assert.equal(tied.rows[0].Rating, tied.rows[1].Rating);
});

test("benchmark settings preserve role, competition and age boundaries and tied midranks", async () => {
  const form = sample("benchmarks");
  const [guards] = await results("benchmarks", form);
  assert.match(guards.note, /Small sample/);
  assert.equal(guards.rows[0].Sample, 3);
  assert.equal(guards.rows[1].Percentile, 66.667);
  assert.equal(guards.rows[2].Percentile, guards.rows[1].Percentile);
  assert.equal(guards.rows[1]["Standard score"], 0.707);
  const file = settingsFile("benchmarks", catalog.benchmarks, { ...form, role: "Starter", minAge: "21", competition: "College" });
  const saved = readSettings("benchmarks", catalog.benchmarks, file)!;
  const [flat] = await results("benchmarks", { ...saved, dataset: form.dataset });
  assert.equal(flat.rows.length, 2);
  assert.equal(flat.rows[0].Percentile, null);
  assert.equal(flat.rows[0]["Standard score"], null);
  const team = { ...JSON.parse(form.dataset)[0], kind: "Team", position: null, role: null, age: null };
  const [teams] = await results("benchmarks", { ...form, kind: "Team", position: "*", dataset: JSON.stringify([team]) });
  assert.equal(teams.rows[0].Sample, 1);
  const [empty] = await results("benchmarks", { ...form, conference: "North" });
  assert.equal(empty.rows.length, 0);
});

test("verified coaching windows follow dates and expose actual counts and interim status", async () => {
  const form = sample("handover");
  form.dataset = JSON.stringify(JSON.parse(form.dataset).reverse());
  const [summary, games] = await results("handover", form);
  assert.match(summary.title, /Interim/);
  assert.deepEqual(games.rows.map((g: { Game: string }) => g.Game), ["G3","G4","G5","G6","G7","G8"]);
  assert.equal(games.rows[3].Window, "After");
  const [short] = await results("handover", { ...form, window: "5" });
  assert.equal(short.rows[1].Played, 3);
  assert.match(short.note, /Short window/);
  const [blocked] = await results("handover", { ...form, verified: "Unverified" });
  assert.deepEqual(blocked.rows, []);
});

test("home advantage pairs once within matching context and excludes neutral venues", async () => {
  const form = sample("homeCourt");
  const [summary, pairs, neutral] = await results("homeCourt", form);
  assert.deepEqual(summary.rows[0], { Pairs: 3, "Home mean": 6, "Away mean": 2, Difference: 4, Unpaired: 1, Neutral: 1 });
  assert.equal(new Set(pairs.rows.map((r: { Away: string }) => r.Away)).size, 3);
  assert.equal(neutral.rows[0].Game, "G8");
  for (const [key, value] of [["strength", "2"], ["travel", "200"]]) {
    const [empty] = await results("homeCourt", { ...form, [key]: value });
    assert.equal(empty.rows[0].Difference, null);
    assert.equal(empty.rows[0].Pairs, 0);
  }
});

test("garbage-time rules preserve inclusive clock, margin, probability and sample totals", async () => {
  const form = sample("competitive");
  const file = settingsFile("competitive", catalog.competitive, form);
  const saved = readSettings("competitive", catalog.competitive, file)!;
  const [totals, decisions] = await results("competitive", { ...saved, dataset: form.dataset });
  assert.deepEqual(decisions.rows.map((r: { Status: string }) => r.Status), ["Included", "Included", "Excluded", "Unknown"]);
  assert.deepEqual(totals.rows.map((r: { Plays: number }) => r.Plays), [4, 2, 1, 1]);
  assert.deepEqual(totals.rows.map((r: { Points: number }) => r.Points), [6, 3, 2, 1]);
  const [revised] = await results("competitive", { ...form, cap: "11" });
  assert.equal(revised.rows[1].Plays, 3);
  assert.equal((await report("competitive", { ...form, low: "100" })).status, 422);
});

test("dated meetings resolve replacements and reverse margin and rest orientation", async () => {
  const form = sample("meetings");
  const [first, games] = await results("meetings", form);
  const [reverse, reversed] = await results("meetings", { ...form, team: form.opponent, opponent: form.team });
  assert.equal(first.rows[0].Meetings, 2);
  assert.equal(reverse.rows[0].Meetings, 2);
  assert.equal(reverse.rows[0].Losses, first.rows[0].Wins);
  assert.equal(reverse.rows[0].Ties, 1);
  assert.equal(first.rows[0]["Mean margin"], 2);
  assert.equal(reverse.rows[0]["Mean margin"], -2);
  assert.equal(games.rows[0]["Rest gap (h)"], 12);
  assert.equal(reversed.rows[0]["Rest gap (h)"], -12);
  assert.equal(games.gameRecords[0].id, "G2");
  assert.equal(games.plot.points[1].name, "G3");
  const data = JSON.parse(form.dataset);
  data[2].fixture = "F1";
  assert.equal((await report("meetings", { ...form, dataset: JSON.stringify(data) })).status, 422);
});

test("fact checks preview the bounded query and export exactly the evidence on screen", async () => {
  const form = sample("factCheck");
  const [preview] = await results("factCheck", form);
  assert.equal(preview.rows[0].Minimum, 30);
  assert.equal(preview.csv, undefined);
  form.action = "Check claim";
  const file = settingsFile("factCheck", catalog.factCheck, form);
  const restored = readSettings("factCheck", catalog.factCheck, file)!;
  const [query, verdict] = await results("factCheck", { ...restored, dataset: form.dataset });
  assert.deepEqual(query, preview);
  assert.equal(verdict.title, "Refuted");
  assert.deepEqual(verdict.csv.split("\r\n").slice(1), verdict.rows.map((r: Record<string, unknown>) => Object.values(r).join(",")));
  assert.equal(verdict.rows[1].Date, "2022-11-06");
  const data = JSON.parse(form.dataset);
  data.games[0].value = 29;
  const [, supported] = await results("factCheck", { ...form, dataset: JSON.stringify(data) });
  assert.match(supported.title, /Supported/);
  data.complete.shift();
  const [, gap] = await results("factCheck", { ...form, dataset: JSON.stringify(data) });
  assert.equal(gap.title, "Inconclusive");
  assert.match(gap.note, /2022/);
});
