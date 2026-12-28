import { z } from "zod";
import type { League } from "./leagueImport.ts";

const key = z.string().regex(/^[A-Za-z0-9_-]{1,48}$/);
const value = z.number().min(-10000).max(10000);
const rule = z.strictObject({
  stat: key,
  points: z.number().min(-100).max(100),
  position: key.optional(),
  threshold: value.optional(),
});
export const scoringProfile = z
  .array(rule)
  .min(1)
  .max(60)
  .refine(
    (rules) =>
      new Set(
        rules.map((r) => JSON.stringify([r.stat, r.position, r.threshold])),
      ).size === rules.length,
  );
export type Profile = z.infer<typeof scoringProfile>;

const projections = z
  .array(
    z.strictObject({
      player: key,
      position: key,
      stats: z
        .array(z.strictObject({ stat: key, value: value.nullable() }))
        .max(60)
        .refine(
          (lines) =>
            new Set(lines.map((line) => line.stat)).size === lines.length,
        ),
    }),
  )
  .min(1)
  .max(600);

export function pprProfile(profile: Profile, points: 0 | 0.5 | 1): Profile {
  return scoringProfile.parse([
    ...scoringProfile
      .parse(profile)
      .filter(
        (r) =>
          r.stat !== "receptions" ||
          r.position !== undefined ||
          r.threshold !== undefined,
      ),
    { stat: "receptions", points },
  ]);
}

export function projectedPoints(
  league: League,
  projection: unknown,
  profile: unknown,
) {
  const rules = scoringProfile.parse(profile);
  const lines = projections.parse(projection);
  const roster = new Set(league.roster.map((p) => p.player));
  if (
    !lines.every((line) => roster.has(line.player)) ||
    new Set(lines.map((line) => line.player)).size !== lines.length
  )
    throw Error("Each player must have one projection and be on the roster.");
  return lines.map((line) => {
    const values = new Map(line.stats.map((s) => [s.stat, s.value]));
    function apply(set: Profile) {
      const contributions = set
        .filter((rule) => !rule.position || rule.position === line.position)
        .map((r) => {
          const input = values.get(r.stat) ?? null;
          const points =
            r.points === 0
              ? 0
              : input === null
                ? null
                : r.threshold === undefined
                  ? input * r.points
                  : input >= r.threshold
                    ? r.points
                    : 0;
          return {
            Stat: r.stat,
            For: r.position ?? "All",
            Input: input,
            Weight: r.points,
            "At least": r.threshold ?? null,
            Points: points === null ? null : +points.toFixed(4),
          };
        });
      const missing = [
        ...new Set(
          contributions.filter((c) => c.Points === null).map((c) => c.Stat),
        ),
      ];
      const total =
        missing.length || !contributions.length
          ? null
          : +contributions
              .reduce((sum, c) => sum + (c.Points ?? 0), 0)
              .toFixed(4);
      return {
        contributions,
        total,
        status: !contributions.length
          ? "No applicable rules"
          : missing.length
            ? "Missing " + missing.join(", ")
            : "Complete",
      };
    }
    const base = apply(league.scoring),
      custom = apply(rules);
    return {
      summary: {
        Player: line.player,
        Position: line.position,
        League: base.total,
        Custom: custom.total,
        Change:
          base.total === null || custom.total === null
            ? null
            : +(custom.total - base.total).toFixed(4),
        "League status": base.status,
        "Custom status": custom.status,
      },
      contributions: custom.contributions,
    };
  });
}
