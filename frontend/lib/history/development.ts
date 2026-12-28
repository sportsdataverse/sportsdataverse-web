import { z } from "zod";
import { fail, round, type Report } from "./read.ts";
import { dataset, distinct, integer, key } from "./sportsInput.ts";

const stint = z.strictObject({
  player: key, team: key, competition: key, season: z.int().min(1900).max(2100),
  age: z.int().min(1).max(100).nullable(), experience: z.int().min(0).max(80).nullable(),
  games: z.int().min(1).max(200), minutes: z.number().min(0).max(10000), points: z.int().min(0).max(100000),
});
const form = z.strictObject({
  competition: key, minGames: integer.pipe(z.int().positive()), minMinutes: integer.pipe(z.int().nonnegative()),
  group: z.enum(["Age", "Experience", "Season"]), dataset: dataset.pipe(z.array(stint).max(1500)),
});

export const development: Report = async params => {
  const q = form.parse(params);
  const records = q.dataset.filter(r => r.competition === q.competition);
  distinct(records.map(r => [r.player, r.season, r.team].join("/")));
  const totals = new Map<string, z.infer<typeof stint>>();
  for (const r of records) {
    const id = r.player + "/" + r.season;
    const current = totals.get(id);
    if (!current) totals.set(id, { ...r });
    else {
      if (r.age !== current.age || r.experience !== current.experience) fail("Use consistent age and experience across team stints.");
      current.games += r.games;
      current.minutes += r.minutes;
      current.points += r.points;
    }
  }
  const eligible = (r: z.infer<typeof stint>) => r.games >= q.minGames && r.minutes >= q.minMinutes;
  const groups = new Map<number, number[]>();
  const rows = [];
  for (const r of [...totals.values()].sort((a, b) => a.season - b.season || a.player.localeCompare(b.player))) {
    const x = q.group === "Age" ? r.age : q.group === "Experience" ? r.experience : r.season;
    if (x === null || !eligible(r)) continue;
    const prior = totals.get(r.player + "/" + (r.season - 1));
    const before = prior && eligible(prior) ? prior.points / prior.games : null;
    const rate = r.points / r.games;
    const changes = groups.get(x) ?? [];
    if (before !== null) changes.push(rate - before);
    groups.set(x, changes);
    rows.push({ Player: r.player, Season: r.season, Age: r.age, Experience: r.experience, Games: r.games, Minutes: round(r.minutes),
      PPG: round(rate), "Prior PPG": before === null ? null : round(before), Change: before === null ? null : round(rate - before) });
  }
  if (!groups.size) return [{ title: "Player development", note: "No eligible seasons. Check the filters and group values.", rows }];
  const cohorts = [];
  for (let x = Math.min(...groups.keys()); x <= Math.max(...groups.keys()); x++) {
    const changes = groups.get(x) ?? [];
    const mean = changes.length ? round(changes.reduce((a, b) => a + b, 0) / changes.length) : null;
    cohorts.push({ [q.group]: x, "Matched seasons": changes.length, "Mean PPG change": mean });
  }
  return [{
    title: q.competition + " · Annual change in points per game", rows: cohorts,
    note: "Each matched player season has equal weight. Missing or filtered prior seasons leave gaps. Unknown group values are excluded.",
    plot: { label: "Mean annual PPG change by " + q.group.toLowerCase(), x: q.group, y: "PPG change", connect: true,
      points: cohorts.map(r => ({ x: r[q.group]!, y: r["Mean PPG change"], name: r["Matched seasons"] + " matches" })) },
  }, { title: "Player seasons", rows }];
};
