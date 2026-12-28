import { z } from "zod";
import { fail, type Report } from "./read.ts";
import { dataset, distinct, key } from "./sportsInput.ts";

const event = z.strictObject({
  id: key, team: key,
  kind: z.enum(["miss", "two", "three", "two+1", "three+1", "ft", "miss-ft",
    "last-ft", "miss-last-ft", "rebound", "foul", "turnover", "end"]),
});
const total = z.int().min(0).max(500);
const game = z.strictObject({
  game: key, final: z.literal(true), opening: key, other: key, score: z.tuple([total, total]),
  events: z.array(event).min(1).max(2000),
});

export const possessions: Report = async params => {
  const { dataset: g } = z.strictObject({ dataset: dataset.pipe(game) }).parse(params);
  if (g.opening === g.other) fail("Identify two distinct teams.");
  distinct(g.events.map(e => e.id));
  const score = [0, 0];
  const rows = [];
  const sequences = [];
  let offense = g.opening;
  let plays: string[] = [];
  let points = 0;
  let rebound = false;
  let shooting = false;
  for (const { id, team, kind } of g.events) {
    if (team !== g.opening && team !== g.other) fail("Unexpected team in event log.");
    if (kind !== "rebound" && kind !== "foul" && team !== offense)
      fail("The event order conflicts with the team in possession.");
    if ((kind === "rebound" && !rebound) || (rebound && !["rebound", "end", "foul"].includes(kind)))
      fail("Reconcile the missed shot and rebound before continuing.");
    if (shooting && kind !== "foul" && !kind.endsWith("ft")) fail("Complete the free throws.");
    const action = kind === "rebound" ? (team === offense ? "Offensive rebound" : "Defensive rebound") : kind;
    plays.push([id, team, action].join(" · "));
    if (kind === "foul") continue;
    const scored = kind.startsWith("two") ? 2 : kind.startsWith("three") ? 3 : kind === "ft" || kind === "last-ft" ? 1 : 0;
    points += scored;
    score[offense === g.opening ? 0 : 1] += scored;
    shooting = kind.endsWith("+1") || kind === "ft" || kind === "miss-ft";
    rebound = kind === "miss" || kind === "miss-last-ft";
    if (shooting || rebound || (kind === "rebound" && team === offense)) continue;
    const n: number = rows.length + 1;
    rows.push({ Possession: n, Offense: offense, Points: points, Ending: action,
      Events: plays.length, Score: score.join("–") });
    sequences.push({ label: "Possession " + n + " · " + offense, plays });
    offense = offense === g.opening ? g.other : g.opening;
    plays = [];
    points = 0;
  }
  if (plays.length || score.some((n, i) => n !== g.score[i]))
    fail("Incomplete possession or final score mismatch. Check the original event log.");
  return [{ title: g.game + " · " + g.opening + " " + score[0] + " – " + score[1] + " " + g.other,
    note: "Scores use opening team first. An end event closes a period and alternates control. Retained-ball penalties and jump balls are unsupported.",
    rows, sequences }];
};
