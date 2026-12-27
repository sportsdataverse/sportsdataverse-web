import { z } from "zod";
import { fail, type Report } from "./read.ts";
import type { Row } from "../workspaceQuery.ts";

const form = z.strictObject({
  league: z.enum(["mbb", "wbb", "cfb"]), season: z.string().regex(/^\d{4}$/), school: z.string().trim().min(1).max(100),
});

function identity(r: Row) {
  if (typeof r.source !== "string" || !r.source.trim() || !Number.isSafeInteger(r.player_key) || Number(r.player_key) <= 0) return null;
  return JSON.stringify([r.source, r.player_key]);
}

export const portal: Report = async (params, read) => {
  const { league, season, school } = form.parse(params);
  const { rows } = await read(league + ".portal_entries",
    "season source player_key name from_school to_school status entered_at withdrawn_at committed_at", { season });
  const selected = rows.filter(r => [r.from_school, r.to_school].some(n =>
    typeof n === "string" && n.trim().toLowerCase() === school.toLowerCase()));
  const ids = new Map<string, number>();
  const entries = selected.map(r => {
    const id = identity(r);
    if (id && !ids.has(id)) ids.set(id, ids.size + 1);
    return {
      Timeline: id ? ids.get(id) : "Unmatched", Player: r.name, Source: r.source,
      From: r.from_school, Destination: r.to_school, Status: r.status,
      Entered: r.entered_at, Withdrawn: r.withdrawn_at, Committed: r.committed_at,
    };
  });
  const events: Row[] = [];
  if (ids.size) {
    const history = await read(league + ".portal_events", "season source player_key observed_at field old new baseline", { season });
    const fields = new Set(["status", "status_norm", "from_school", "to_school", "entered_at", "withdrawn_at", "committed_at"]);
    for (const row of history.rows) {
      const id = identity(row);
      if (!id || !ids.has(id) || !fields.has(String(row.field))) continue;
      if (typeof row.observed_at !== "string" || !Number.isFinite(Date.parse(row.observed_at)) ||
          typeof row.baseline !== "boolean") fail("Incomplete transfer history.");
      events.push({
        Timeline: ids.get(id), Observed: row.observed_at, Type: row.baseline ? "Initial record" : "Change",
        Field: row.field, Previous: row.old, Current: row.new,
      });
    }
    events.sort((a, b) => Number(a.Timeline) - Number(b.Timeline) || Date.parse(String(a.Observed)) - Date.parse(String(b.Observed)));
  }
  return [
    { title: school + " · " + season + " · " + league.toUpperCase(), rows: entries, note: "Timeline numbers apply to this report only. Unmatched entries have no reliable event link." },
    { title: "Recorded changes", rows: events, note: "A missing event history does not establish a player's status." },
  ];
};
