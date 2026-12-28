import { z } from "zod";
import { archive, finals, includesTeam, margin } from "./editorial.ts";
import { dataset, key, distinct } from "./sportsInput.ts";
import { fail, type Report, type Panel, round } from "./read.ts";
import { gameNotes } from "./gameNotes.ts";

const roster = z.strictObject({
  team: key,
  source: key,
  checked: z.iso.date(),
  players: z
    .array(z.strictObject({ id: key, name: key, position: key }))
    .min(1)
    .max(80),
});
const form = z.strictObject({
  team: key,
  opponent: key,
  start: z.iso.date(),
  cutoff: z.iso.date(),
  dataset: dataset.pipe(
    z.strictObject({ rosters: z.array(roster).max(2), games: archive }),
  ),
});

export const mediaGuide: Report = async (params, read) => {
  const {
    team,
    opponent,
    start,
    cutoff,
    dataset: { rosters, games },
  } = form.parse(params);
  const teams = [team, opponent];
  if (team === opponent || start > cutoff)
    fail("Select distinct teams and a valid season range.");
  distinct(rosters.map((r) => r.team));
  distinct(rosters.flatMap((r) => r.players.map((p) => p.id)));
  if (
    rosters.some(
      (r) => !teams.includes(r.team) || r.checked < start || r.checked > cutoff,
    )
  )
    fail("Use a checked roster per team from within the selected period.");
  const results = finals(games, cutoff).filter(
    (g) => g.date >= start && teams.some((t) => includesTeam(g, t)),
  );
  const panels: Panel[] = [];
  for (const t of teams) {
    const roster = rosters.find((r) => r.team === t);
    const schedule = results.filter((g) => includesTeam(g, t));
    const scores = schedule.map((g) => margin(g, t));
    const missing = [
      !roster ? "roster" : null,
      !scores.length ? "schedule" : null,
    ].filter(Boolean);
    panels.push({
      title: t + " · Season summary",
      note:
        start +
        " through " +
        cutoff +
        " · " +
        (missing.length
          ? "Missing " + missing.join(" and ") + " coverage."
          : "Totals use supplied finals only."),
      rows: scores.length
        ? [
            {
              Games: scores.length,
              Wins: scores.filter((d) => d > 0).length,
              Losses: scores.filter((d) => d < 0).length,
              Ties: scores.filter((d) => d === 0).length,
              "Mean margin": round(
                scores.reduce((s, d) => s + d, 0) / scores.length,
              ),
              "Largest margin": Math.max(...scores),
            },
          ]
        : [],
      plot: scores.length
        ? {
            label: t + " · scoring margin",
            x: "Game",
            y: "Points",
            points: schedule.map((g, i) => ({
              x: i + 1,
              y: scores[i],
              name: g.game,
            })),
          }
        : undefined,
    });
    panels.push({
      title: t + " · Roster",
      note: roster
        ? roster.source + " · Checked " + roster.checked
        : "Missing roster coverage.",
      rows:
        roster?.players.map((p) => ({
          Player: p.name,
          ID: p.id,
          Position: p.position,
        })) ?? [],
    });
  }
  const [notes] = await gameNotes(
    { team, opponent, cutoff, dataset: JSON.stringify({ games: results }) },
    read,
  );
  panels.push({ ...notes, title: "Matchup notes · " + notes.title });
  const sources = [
    ...rosters.map((r) => ({
      ID: "Roster " + r.team,
      Date: r.checked,
      Source: r.source,
      record: r,
    })),
    ...results.map((g) => ({
      ID: "Game " + g.game,
      Date: g.date,
      Source: g.source,
      record: g,
    })),
  ];
  return [
    ...panels,
    {
      title: "Source index · " + cutoff,
      rows: sources.map(({ ID, Date, Source }) => ({ ID, Date, Source })),
      gameRecords: sources.map((s) => ({
        id: s.ID,
        source: JSON.stringify(s.record, null, 2),
      })),
    },
  ];
};
