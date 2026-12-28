import { z } from "zod";
import { fail, round, type Report } from "./read.ts";
import { dataset, distinct, key } from "./sportsInput.ts";

const score = z.int().min(0).max(500);
const rest = z.number().min(0).max(8760).nullable();
const fields = { fixture: key, game: key, date: z.iso.date(), home: key, away: key };
const event = z.discriminatedUnion("status", [
  z.strictObject({ ...fields, status: z.enum(["Postponed", "Scheduled", "Cancelled"]) }),
  z.strictObject({ ...fields, status: z.literal("Final"), score: z.tuple([score, score]), rest: z.tuple([rest, rest]) }),
]).refine(e => e.home !== e.away);
const form = z.strictObject({ team: key, opponent: key, cutoff: z.iso.date(), dataset: dataset.pipe(z.array(event).max(500)) });
const average = (values: number[]) => values.length ? round(values.reduce((a, b) => a + b, 0) / values.length) : null;

export const meetings: Report = async params => {
  const q = form.parse(params);
  if (q.team === q.opponent) fail("Select two distinct teams.");
  const games = q.dataset.filter(e => e.status === "Final")
    .filter(e => e.date <= q.cutoff && ((e.home === q.team && e.away === q.opponent) || (e.home === q.opponent && e.away === q.team)))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.game < b.game ? -1 : 1));
  distinct(games.map(g => g.fixture));
  distinct(games.map(g => g.game));

  const rows = games.map((g, i) => {
    const side = g.home === q.team ? 0 : 1;
    const [a, b] = g.rest;
    return { Meeting: i + 1, Game: g.game, Date: g.date, Site: side ? "Away" : "Home",
      Scored: g.score[side], Allowed: g.score[1 - side], Margin: g.score[side] - g.score[1 - side],
      "Rest gap (h)": a === null || b === null ? null : round(side ? b - a : a - b) };
  });
  const gaps = rows.flatMap(r => r["Rest gap (h)"] === null ? [] : [r["Rest gap (h)"]]);
  return [
    { title: q.team + " vs " + q.opponent + " through " + q.cutoff, rows: [{
      Meetings: rows.length, Wins: rows.filter(g => g.Margin > 0).length, Losses: rows.filter(g => g.Margin < 0).length,
      Ties: rows.filter(g => !g.Margin).length, "Mean margin": average(rows.map(g => g.Margin)),
      "Mean rest gap (h)": average(gaps), "Known rest pairs": gaps.length,
    }] },
    { title: "Completed games", rows,
      gameRecords: games.map(g => ({ id: g.game, source: JSON.stringify(g, null, 2) })),
      plot: rows.length ? { label: q.team + " scoring margins", x: "Meeting", y: "Margin",
        points: rows.map(r => ({ name: r.Game, x: r.Meeting, y: r.Margin })) } : undefined },
  ];
};
