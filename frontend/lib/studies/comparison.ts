import { z } from "zod";
import {
  id,
  value,
  count,
  groups,
  unique,
  mean,
  round,
  study,
} from "./shared.ts";

const rows = z
  .array(z.strictObject({ player: id, game: id, value }))
  .min(1)
  .max(500);
function ranks(input: z.infer<typeof rows>) {
  const list = groups(input, (r) => r.player)
    .map(([player, games]) => ({
      player,
      score: mean(games.map((r) => r.value)),
    }))
    .sort((a, b) => b.score - a.score);
  const rank = new Map<string, number>();
  let place = 0;
  list.forEach(({ player, score }, i) => {
    if (!i || score !== list[i - 1].score) place = i + 1;
    rank.set(player, place);
  });
  return rank;
}
export const sensitivity = study(
  "Find rankings driven by one game",
  "Hobby",
  "Enter one value per player per game for a single higher-is-better metric. Compare mean ranks while removing each game for everyone. Ties share a rank. A player needs a remaining game to be ranked.",
  z.strictObject({ metric: id, rows }),
  {
    metric: "Points",
    rows: [
      { player: "Lee", game: "a", value: 50 },
      { player: "Lee", game: "b", value: 8 },
      { player: "Stone", game: "a", value: 22 },
      { player: "Stone", game: "b", value: 22 },
    ],
  },
  ({ metric, rows }) => {
    unique(rows, (r) => r.player + "|" + r.game);
    const full = ranks(rows);
    const impact = new Map<
      string,
      {
        Player: string;
        Rank: number;
        Without: number;
        Game: string;
        Movement: number;
      }
    >();
    for (const game of new Set(rows.map((r) => r.game))) {
      for (const [player, n] of ranks(rows.filter((r) => r.game !== game))) {
        const original = full.get(player)!;
        const shift = Math.abs(original - n);
        if ((impact.get(player)?.Movement ?? -1) < shift)
          impact.set(player, {
            Player: player,
            Rank: original,
            Without: n,
            Game: game,
            Movement: shift,
          });
      }
    }
    const ordered = [...impact.values()].sort(
      (a, b) => b.Movement - a.Movement || a.Rank - b.Rank,
    );
    const top = ordered[0];
    return {
      note: top
        ? top.Player +
          " moved " +
          top.Movement +
          " places without " +
          top.Game +
          ". Squares show the ten largest absolute changes from zero to " +
          Math.max(1, top.Movement) +
          "."
        : "No players had games left to rank.",
      tables: top
        ? [
            {
              title: metric + " · first largest change per player",
              rows: ordered,
            },
          ]
        : [],
      marks: ordered.slice(0, 10).map((r, i) => ({
        label: r.Player + " · " + r.Movement,
        x: 5 + (r.Movement / Math.max(1, top.Movement)) * 90,
        y: 5 + i * 10,
      })),
    };
  },
);

const matchup = {
  opponent: id,
  venue: z.enum(["home", "away"]),
  minutes: count,
};
const period = z
  .array(z.strictObject({ ...matchup, game: id, date: z.iso.date(), value }))
  .min(1)
  .max(800);
const base = {
  opponent: "North",
  venue: "home" as const,
  minutes: 25,
  game: "one",
  date: "2025-01-01",
  value: 10,
};
export const improvement = study(
  "Compare matched games",
  "Developer",
  "Supply two non-overlapping date ranges for one player. Pair games chronologically within identical opponent, venue and whole-minute workload. Fewer than two pairs cannot support an estimate.",
  z.strictObject({ before: period, after: period }),
  {
    before: [base, { ...base, game: "two", date: "2025-01-02", value: 12 }],
    after: [
      { ...base, game: "three", date: "2025-02-01" },
      { ...base, game: "four", date: "2025-02-02", value: 12 },
      {
        ...base,
        game: "five",
        date: "2025-02-03",
        opponent: "West",
        value: 26,
      },
    ],
  },
  ({ before, after }) => {
    unique([...before, ...after], (r) => r.game);
    const byDate = (a: (typeof before)[number], b: typeof a) =>
      a.date.localeCompare(b.date);
    before.sort(byDate);
    after.sort(byDate);
    if (before[before.length - 1].date >= after[0].date)
      throw Error("The first range must end before the second begins.");
    const key = (r: (typeof before)[number]) =>
      [r.opponent, r.venue, r.minutes].join("|");
    const later = new Map(groups(after, key));
    const pairs = before.flatMap((a) => {
      const b = later.get(key(a))?.shift();
      return b
        ? [{ Before: a.game, After: b.game, Change: b.value - a.value }]
        : [];
    });
    const used = new Set(pairs.flatMap((p) => [p.Before, p.After]));
    const missing = [...before, ...after].filter((r) => !used.has(r.game));
    return {
      note:
        "Raw change " +
        round(
          mean(after.map((r) => r.value)) - mean(before.map((r) => r.value)),
        ) +
        ". " +
        (pairs.length >= 2
          ? "Matched change " + round(mean(pairs.map((r) => r.Change))) + "."
          : "Insufficient overlap.") +
        " " +
        missing.length +
        " unmatched.",
      tables: [
        { title: "Matched pairs", rows: pairs },
        { title: "Unmatched games", rows: missing },
      ].filter((t) => t.rows.length),
    };
  },
);

const home = {
  game: "one",
  date: "2025-03-04",
  venue: "home" as const,
  opponent: "East",
  value: 110,
};
export const gaps = study(
  "Bound the effect of missing games",
  "Scale",
  "Include the entire expected schedule for one team. Enter null for a missing game. Low and high are hypothetical values for each missing game. The bounds apply to the full-season average.",
  z.strictObject({
    low: value,
    high: value,
    games: z
      .array(
        z.strictObject({
          game: id,
          date: z.iso.date(),
          venue: matchup.venue,
          opponent: id,
          value: value.nullable(),
        }),
      )
      .min(1)
      .max(2500),
  }),
  {
    low: 80,
    high: 120,
    games: [home, { ...home, game: "two", venue: "away", value: null }],
  },
  ({ low, high, games }) => {
    if (low > high) throw Error("Low cannot exceed high.");
    unique(games, (r) => r.game);
    const observed = games.flatMap((r) => (r.value === null ? [] : [r.value]));
    const average = (n: number) => round(mean(games.map((r) => r.value ?? n)));
    const coverage = groups(games, (r) =>
      [r.date.slice(0, 7), r.venue, r.opponent].join(" · "),
    ).map(([group, rows]) => ({
      Group: group,
      Expected: rows.length,
      Observed: rows.filter((r) => r.value !== null).length,
      Missing:
        rows
          .filter((r) => r.value === null)
          .map((r) => r.game)
          .join(", ") || "None",
    }));
    return {
      note:
        "Observed mean " +
        (observed.length ? round(mean(observed)) : "unavailable") +
        ". Full schedule range " +
        average(low) +
        " to " +
        average(high) +
        ".",
      tables: [{ title: "Month, venue and opponent", rows: coverage }],
    };
  },
);

const team = z.strictObject({ player: id, team: id });
const cohort = [
  { player: "A", team: "Denver" },
  { player: "B", team: "Atlanta" },
  { player: "C", team: "Boston" },
];
export const cohorts = study(
  "Track a fixed player cohort",
  "Developer",
  "List all observed players for each follow-up season. Only explicit exits leave the active roster. Missing players remain in the original denominator. Transfers compare with the original team.",
  z.strictObject({
    cohort: z.array(team).min(1).max(500),
    seasons: z
      .array(
        z.strictObject({
          year: z.int().min(1800).max(2200),
          players: z.array(team).max(1000),
          exits: z.array(id).max(500),
        }),
      )
      .min(1)
      .max(20),
  }),
  {
    cohort,
    seasons: [
      {
        year: 2026,
        players: [
          { player: "A", team: "Phoenix" },
          { player: "D", team: "Houston" },
        ],
        exits: ["C"],
      },
    ],
  },
  ({ cohort, seasons }) => {
    unique(cohort, (p) => p.player);
    unique(seasons, (s) => String(s.year));
    const starting = new Set(cohort.map((p) => p.player));
    const rows = seasons.map(({ year, players, exits }) => {
      unique([...players.map((p) => p.player), ...exits], (p) => p);
      if (exits.some((p) => !starting.has(p)))
        throw Error("Each exit must belong to the original cohort.");
      const roster = new Map(players.map((p) => [p.player, p.team]));
      const listed = (
        pick: (
          team: string | undefined,
          player: (typeof cohort)[number],
        ) => boolean,
      ) =>
        cohort
          .filter((p) => pick(roster.get(p.player), p))
          .map((p) => p.player);
      const retained = listed((t, p) => t === p.team);
      const transfers = listed((t, p) => !!t && t !== p.team);
      const missing = listed((t, p) => !t && !exits.includes(p.player));
      const newcomers = players
        .filter((p) => !starting.has(p.player))
        .map((p) => p.player);
      const show = (ids: string[]) =>
        ids.length + " · " + (ids.join(", ") || "None");
      return {
        Year: year,
        Original:
          retained.length + transfers.length + missing.length + exits.length,
        Retained: show(retained),
        Transfers: show(transfers),
        Missing: show(missing),
        Exits: show(exits),
        Newcomers: show(newcomers),
      };
    });
    return {
      note:
        cohort.length + " original players. Newcomers are shown separately.",
      tables: [{ title: "Roster by season", rows }],
    };
  },
);
