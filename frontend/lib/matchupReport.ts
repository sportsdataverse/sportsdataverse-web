import { z } from "zod";
import { nextRun } from "./reportSchedule.ts";
const name = z.string().trim().min(1).max(72);
const instant = z.string().datetime({ offset: true });
const snapshot = z
  .strictObject({
    game: name,
    home: name,
    away: name,
    tip: instant,
    published: instant,
    status: z.enum(["scheduled", "postponed", "final"]),
    sections: z
      .array(
        z.strictObject({
          team: name,
          section: z.enum(["lineup", "form", "forecast"]),
          source: name,
          asOf: instant,
          summary: z.string().trim().min(1).max(180),
        }),
      )
      .min(1)
      .max(6),
  })
  .refine(
    (s) =>
      s.home !== s.away &&
      s.sections.every(
        (r) =>
          [s.home, s.away].includes(r.team) &&
          Date.parse(r.asOf) <= Date.parse(s.published),
      ) &&
      new Set(s.sections.map((r) => JSON.stringify([r.team, r.section])))
        .size === s.sections.length,
  );
export const approved = snapshot.array().min(1).max(100);
export type Snapshot = z.infer<typeof snapshot>;
export type Format = "matchup" | "home opponent" | "away opponent";

export function datedReport(
  archive: Snapshot[],
  game: string,
  format: Format,
  cutoff: number,
) {
  const eligible = archive
    .filter((s) => s.game === game && Date.parse(s.published) <= cutoff)
    .sort((a, b) => Date.parse(b.published) - Date.parse(a.published));
  const latest = eligible[0];
  if (
    !latest ||
    (eligible[1] &&
      Date.parse(eligible[1].published) === Date.parse(latest.published))
  )
    return null;
  const rows = latest.sections.filter(
    (r) =>
      format === "matchup" ||
      r.team === (format === "home opponent" ? latest.away : latest.home),
  );
  return {
    title: latest.away + " at " + latest.home,
    status: latest.status,
    tip: latest.tip,
    published: latest.published,
    rows,
  };
}

export function planReports(
  archive: Snapshot[],
  game: string,
  format: Format,
  cutoff: number,
  time: string,
) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || !Number.isFinite(cutoff))
    return [];
  let at = cutoff;
  return Array.from({ length: 3 }, () => {
    at = nextRun(
      { time, cadence: "daily", weekday: 0, zone: "UTC", format: "csv" },
      at,
    );
    const report = datedReport(archive, game, format, at);
    return {
      id: JSON.stringify([game, format, at]),
      due: new Date(at).toISOString(),
      status: !report?.rows.length
        ? "No snapshot"
        : report.status === "postponed"
          ? "Hold · postponed"
          : "Preview ready",
    };
  });
}

export const example = snapshot.parse({
  game: "example",
  home: "Harbor",
  away: "Summit",
  tip: "2026-01-14T22:00:00Z",
  published: "2026-01-14T12:00:00Z",
  status: "scheduled",
  sections: ["Harbor", "Summit"].flatMap((team, i) =>
    ["lineup", "form", "forecast"].map((section, j) => ({
      team,
      section,
      source: "Fictional fixture",
      asOf: "2026-01-14T11:00:00Z",
      summary: [
        i ? "Starting five unchanged" : "Two new starters",
        i ? "3–2 over five games" : "4–1 over five games",
        i ? "45% win probability" : "55% win probability",
      ][j],
    })),
  ),
});
