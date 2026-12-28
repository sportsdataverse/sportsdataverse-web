import { z } from "zod";
import {
  archive,
  finals,
  includesTeam,
  margin,
  type Final,
} from "./editorial.ts";
import { dataset, key, distinct } from "./sportsInput.ts";
import { fail, round, type Report } from "./read.ts";

const form = z.strictObject({
  followed: z
    .string()
    .max(600)
    .transform((v) => v.split(","))
    .pipe(z.array(key).min(1).max(12)),
  end: z.iso.date(),
  asOf: z.iso.date(),
  dataset: dataset.pipe(archive),
});

function streak(history: Final[], team: string) {
  if (!history.length) return "Start";
  const last = Math.sign(margin(history[history.length - 1], team));
  let count = 0;
  for (
    let i = history.length - 1;
    i >= 0 && Math.sign(margin(history[i], team)) === last;
    i--
  )
    count++;
  return (last > 0 ? "W" : last < 0 ? "L" : "T") + count;
}

export const storylines: Report = async (params) => {
  const { followed, end, asOf, dataset } = form.parse(params);
  distinct(followed);
  const today = new Date().toISOString().slice(0, 10);
  if (end >= today || asOf < end || asOf > today || end < "1900-01-01")
    fail(
      "Choose a completed seven-day period and a revision date from its end through today.",
    );
  const start = new Date(Date.parse(end) - 6 * 86400000)
    .toISOString()
    .slice(0, 10);
  const all = finals(dataset, asOf).filter(
    (g) => g.date <= end && followed.some((t) => includesTeam(g, t)),
  );
  const items = all
    .flatMap((game, i) => {
      if (game.date < start) return [];
      const claims = followed
        .filter((t) => includesTeam(game, t))
        .map((team) => {
          const prior = all.slice(0, i).filter((g) => includesTeam(g, team));
          const through = [...prior, game];
          const diff = margin(game, team);
          const w = through.filter((g) => margin(g, team) > 0).length;
          const l = through.filter((g) => margin(g, team) < 0).length;
          const tail = prior.filter(
            (g) => Math.abs(margin(g, team)) >= Math.abs(diff),
          ).length;
          const rarity = 1 - (tail + 1) / through.length;
          const score = (g: Final) => g.score[g.home === team ? 0 : 1];
          const high =
            prior.length > 0 && prior.every((g) => score(g) < score(game));
          return {
            team,
            record: [w, l, through.length - w - l].join("–"),
            before: streak(prior, team),
            after: streak(through, team),
            points: score(game),
            high,
            rarity,
            tail,
            prior: prior.map((g) => g.game),
          };
        });
      const rarity = Math.max(...claims.map((c) => c.rarity));
      const row = {
        Game: game.game,
        Date: game.date,
        Matchup: game.home + " vs " + game.away,
        Story: claims
          .map(
            (c) =>
              c.team +
              " " +
              c.record +
              " · " +
              c.before +
              " → " +
              c.after +
              " · " +
              c.points +
              " points" +
              (c.high ? " (new high)" : ""),
          )
          .join(" / "),
        "Rarity %": round(100 * rarity),
        Revision:
          game.revision > 1 ? "Corrected v" + game.revision : "Original",
      };
      return [
        {
          row,
          rarity,
          evidence: {
            id: game.game,
            source: JSON.stringify(
              {
                query:
                  "Supplied finals through this game by date then ID, one latest revision per game",
                start,
                end,
                asOf,
                game,
                claims,
              },
              null,
              2,
            ),
          },
        },
      ];
    })
    .sort(
      (a, b) => b.rarity - a.rarity || a.row.Game.localeCompare(b.row.Game),
    );
  return [
    {
      title: "Weekly storylines · " + start + " to " + end,
      rows: items.map((i) => i.row),
      gameRecords: items.map((i) => i.evidence),
      note: "Records show wins, losses and ties across supplied finals. Streaks show the change at each game. Rarity is the share of games through that matchup with a smaller absolute margin, taking the higher share for two followed teams. Select a game ID for its calculation.",
    },
    {
      title: "Source ledger through " + end,
      rows: all.map((g) => ({
        Game: g.game,
        Date: g.date,
        Source: g.source,
        Revision: g.revision,
        Home: g.home,
        Away: g.away,
        Score: g.score.join("–"),
      })),
    },
  ];
};
