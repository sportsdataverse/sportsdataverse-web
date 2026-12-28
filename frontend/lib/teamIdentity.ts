import { z } from "zod";

const label = z.string().trim().min(1).max(50);
const count = z.int().min(0).max(1_000_000);
const fields = { league: label, team: label, games: z.int().min(1).max(200) };
const team = z.discriminatedUnion("sport", [
  z.strictObject({
    ...fields,
    sport: z.literal("football"),
    passes: count,
    runs: count,
    yards: z.int().min(-100_000).max(1_000_000),
  }),
  z.strictObject({
    ...fields,
    sport: z.literal("basketball"),
    possessions: count,
    threes: count,
    attempts: count,
    points: count,
  }),
]);
export const identitySchema = z
  .strictObject({
    season: z.int().min(1900).max(2100),
    teams: z.array(team).min(2).max(300),
  })
  .refine(
    ({ teams }) =>
      new Set(teams.map((t) => JSON.stringify([t.league, t.team]))).size ===
        teams.length &&
      teams.every(
        (t) =>
          t.sport === teams[0].sport &&
          (t.sport !== "basketball" || t.threes <= t.attempts),
      ),
  );
export type Season = z.infer<typeof identitySchema>;

function metrics(t: Season["teams"][number]) {
  if (t.sport === "football") {
    const snaps = t.passes + t.runs;
    return [
      { label: "Classified snaps / game", value: snaps / t.games },
      {
        label: "Pass share (%)",
        value: snaps ? (100 * t.passes) / snaps : null,
      },
      {
        label: "Yards / classified snap",
        value: snaps ? t.yards / snaps : null,
      },
    ];
  }
  return [
    { label: "Possessions / game", value: t.possessions / t.games },
    {
      label: "Three-point attempt share (%)",
      value: t.attempts ? (100 * t.threes) / t.attempts : null,
    },
    {
      label: "Points / 100 possessions",
      value: t.possessions ? (100 * t.points) / t.possessions : null,
    },
  ];
}

export function compareIdentity(
  season: Season,
  selected: number[],
  league: string,
) {
  const peers = season.teams.filter((t) => t.league === league).map(metrics);
  return selected.flatMap((index) => {
    const t = season.teams[index];
    return metrics(t).map(({ label, value }, i) => {
      const values = peers.flatMap((p) => p[i].value ?? []);
      const rank =
        value === null || !values.length
          ? null
          : (100 *
              values.reduce(
                (sum, v) => sum + (v < value ? 1 : v === value ? 0.5 : 0),
                0,
              )) /
            values.length;
      return {
        Team: t.team,
        League: t.league,
        Measure: label,
        Value: value === null ? null : +value.toFixed(2),
        Percentile: rank === null ? null : +rank.toFixed(1),
        Peers: values.length,
      };
    });
  });
}

export const examples: Record<"Football" | "Basketball", Season> = {
  Football: {
    season: 2025,
    teams: [
      {
        sport: "football",
        team: "Harbor",
        league: "East",
        games: 2,
        passes: 60,
        runs: 40,
        yards: 580,
      },
      {
        sport: "football",
        team: "Summit",
        league: "East",
        games: 2,
        passes: 42,
        runs: 68,
        yards: 605,
      },
      {
        sport: "football",
        team: "Timber",
        league: "West",
        games: 2,
        passes: 80,
        runs: 40,
        yards: 745,
      },
      {
        sport: "football",
        team: "Gulf",
        league: "West",
        games: 2,
        passes: 70,
        runs: 30,
        yards: 456,
      },
    ],
  },
  Basketball: {
    season: 2025,
    teams: [
      {
        sport: "basketball",
        team: "Port",
        league: "North",
        games: 2,
        possessions: 194,
        threes: 64,
        attempts: 164,
        points: 203,
      },
      {
        sport: "basketball",
        team: "Mill",
        league: "North",
        games: 2,
        possessions: 187,
        threes: 69,
        attempts: 171,
        points: 212,
      },
      {
        sport: "basketball",
        team: "Shore",
        league: "South",
        games: 2,
        possessions: 192,
        threes: 60,
        attempts: 161,
        points: 197,
      },
      {
        sport: "basketball",
        team: "Park",
        league: "South",
        games: 2,
        possessions: 186,
        threes: 67,
        attempts: 173,
        points: 193,
      },
    ],
  },
};
