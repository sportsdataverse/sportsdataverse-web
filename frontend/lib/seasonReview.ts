import { z } from "zod";
import { datasets } from "./publicData.ts";
import { initialQuery, type Query } from "./workspaceQuery.ts";

const season = z.int().min(1850).max(2100);
export const reviewRequest = z
  .strictObject({
    league: z.enum(["nba", "wnba", "mbb", "wbb"]),
    from: season,
    to: season,
    match: z.enum(["athlete_id", "team_id"]),
    id: z.string().regex(/^[1-9]\d{0,13}$/),
    conference: z.boolean(),
  })
  .refine(
    (r) =>
      r.to > r.from &&
      (!r.conference ||
        (r.match === "team_id" && ["mbb", "wbb"].includes(r.league))),
  );
export function seasonOf(q: Query) {
  if (q.column !== "season" || q.operator !== "eq" || !/^\d{4}$/.test(q.value))
    return null;
  const parsed = season.safeParse(Number(q.value));
  return parsed.success ? parsed.data : null;
}
export function roll(q: Query, year: number) {
  const start = seasonOf(q);
  if (!start || !season.safeParse(year).success || year <= start)
    throw Error("Choose a later season through 2100.");
  return { ...q, value: String(year) };
}
export function diagnose(q: Query) {
  const catalog = datasets.find(
    (d) =>
      d.league.toLowerCase() === q.league &&
      (d.stem === q.table ||
        (d.slug === "nba-schedule" && q.table === "schedule")),
  );
  const years = catalog?.releases.map((s) => s.year) ?? [];
  if (q.league === "mbb" && q.table === "schedule") years.push(2025);
  const selected = seasonOf(q);
  const day = q.column.endsWith("_date") && q.operator === "eq";
  let reason =
    "The query returned no rows. That is different from a recorded zero. Try the same table without the filter.";
  if (q.column === "season" && q.operator === "eq") {
    reason = !selected
      ? "Use a four-digit season from 1850 through 2100."
      : years.includes(selected)
        ? "The public archive lists this season. The workspace data can differ by release. Check your dataset and filters."
        : "This season is not verified in the public archive here. This does not establish whether the season was played.";
  } else if (day)
    reason = z.iso.date().safeParse(q.value).success
      ? "Check the published calendar date and whether the game was rescheduled."
      : "Use a valid calendar date in YYYY-MM-DD format.";
  else if (q.column === "athlete_id" || q.column === "team_id")
    reason =
      "Check the ID in the correct league. A player may have changed teams. A team name can change without its ID changing.";
  const year = years.find((y) => y !== selected);
  const alternative = year
    ? {
        ...initialQuery(q.league, q.table),
        column: "season",
        value: String(year),
        limit: 3,
      }
    : q.column
      ? { ...initialQuery(q.league, q.table), limit: 3 }
      : null;
  return { reason, years, alternative };
}
