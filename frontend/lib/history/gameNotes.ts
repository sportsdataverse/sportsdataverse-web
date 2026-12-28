import { z } from "zod";
import {
  archive,
  finals,
  includesTeam,
  margin,
  type Final,
} from "./editorial.ts";
import { dataset, key } from "./sportsInput.ts";
import { fail, round, type Report } from "./read.ts";

const form = z.strictObject({
  team: key,
  opponent: key,
  cutoff: z.iso.date(),
  dataset: dataset.pipe(
    z.strictObject({
      games: archive,
      projection: z
        .strictObject({
          team: key,
          opponent: key,
          model: key,
          published: z.iso.date(),
          event: z.iso.date(),
          winPct: z.number().min(0).max(100),
        })
        .optional(),
    }),
  ),
});

export const gameNotes: Report = async (params) => {
  const {
    team,
    opponent,
    cutoff,
    dataset: { games, projection },
  } = form.parse(params);
  if (team === opponent) fail("Choose two different teams.");
  const data = finals(games, cutoff);
  const history = (t: string) => data.filter((g) => includesTeam(g, t));
  const meetings = history(team).filter((g) => includesTeam(g, opponent));
  const rows: { Topic: string; Finding: string; Evidence: string }[] = [];
  const gameRecords: { id: string; source: string }[] = [];
  const add = (
    topic: string,
    finding: string,
    query: string,
    events: Final[],
    model?: typeof projection,
  ) => {
    const id = "E" + (rows.length + 1);
    rows.push({ Topic: topic, Finding: finding, Evidence: id });
    gameRecords.push({
      id,
      source: JSON.stringify(
        {
          team,
          opponent,
          from: events[0]?.date ?? model?.published ?? null,
          through: cutoff,
          query,
          records: events,
          projection: model,
        },
        null,
        2,
      ),
    });
  };
  const missing = "Unavailable";
  const wins = (list: Final[], t: string) =>
    list.filter((g) => margin(g, t) > 0).length;
  const recent = (t: string) => history(t).slice(-5);
  const avg = (list: Final[], t: string) =>
    list.reduce((s, g) => s + margin(g, t), 0) / list.length;
  const record = (list: Final[], t: string) =>
    list.length
      ? [
          wins(list, t),
          list.filter((g) => margin(g, t) < 0).length,
          list.filter((g) => !margin(g, t)).length,
        ].join("–")
      : missing;
  add(
    "Series · " + team,
    record(meetings, team),
    "All head-to-head finals · wins, losses, ties",
    meetings,
  );
  for (const t of [team, opponent]) {
    const last = recent(t),
      all = history(t);
    add(
      t + " · recent form",
      last.length
        ? record(last, t) + " · mean margin " + round(avg(last, t))
        : missing,
      "Last five finals or fewer · W–L–T and mean margin",
      last,
    );
    const n = wins(all, t);
    add(
      t + " · milestone",
      all.length
        ? 10 - (n % 10) + " wins to reach " + (n + 10 - (n % 10))
        : missing,
      "Wins in supplied finals to next multiple of ten",
      all,
    );
  }
  const a = recent(team),
    b = recent(opponent);
  const edge = a.length && b.length ? avg(a, team) - avg(b, opponent) : null;
  add(
    "Scoring edge",
    edge === null
      ? missing
      : edge === 0
        ? "Even"
        : (edge > 0 ? team : opponent) + " by " + round(Math.abs(edge)),
    "Difference between recent mean margins, last five per team",
    data.filter((g) => a.includes(g) || b.includes(g)),
  );
  const biggest = meetings.reduce<Final | undefined>(
    (prev, g) =>
      !prev || Math.abs(margin(g, team)) > Math.abs(margin(prev, team))
        ? g
        : prev,
    undefined,
  );
  add(
    "Largest separation",
    biggest
      ? biggest.game + " · " + Math.abs(margin(biggest, team)) + " points"
      : missing,
    "Maximum absolute series margin, earliest tie",
    meetings,
  );
  const latest = meetings.at(-1);
  add(
    "Latest vs earlier",
    latest && meetings.length > 1
      ? round(margin(latest, team) - avg(meetings.slice(0, -1), team)) +
          " points"
      : missing,
    "Latest series margin minus mean of earlier meetings for " + team,
    meetings,
  );
  const forecast =
    projection &&
    projection.team === team &&
    projection.opponent === opponent &&
    projection.published <= cutoff &&
    projection.event > cutoff
      ? projection
      : undefined;
  add(
    "Model projection",
    forecast
      ? forecast.model +
          " · " +
          team +
          " win probability " +
          forecast.winPct +
          "% for " +
          forecast.event
      : missing,
    "Supplied forecast issued by cutoff for a future game, excluded from all records",
    [],
    forecast,
  );
  return [
    {
      title: team + " vs " + opponent + " · through " + cutoff,
      rows,
      gameRecords,
      note: "Only supplied finals count. Records show wins, losses and ties. Milestones refer to this sample. Open the matching evidence ID below to inspect each calculation and its sources.",
      plot: meetings.length
        ? {
            label: team + " · series scoring margins",
            x: "Meeting",
            y: "Points",
            points: meetings.map((g, i) => ({
              x: i + 1,
              y: margin(g, team),
              name: g.game,
            })),
          }
        : undefined,
    },
  ];
};
