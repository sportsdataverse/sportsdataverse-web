import { z } from "zod";
import { board, type Draft } from "./draftBoard.ts";
import { league } from "./leagueImport.ts";
import { id, unique } from "./fantasyLineup.ts";
import { projectedPoints } from "./customScoring.ts";
import { bestBall } from "./bestBall.ts";

export const defaults = {
  name: "Example",
  sport: "nba",
  teams: "A,B",
  budget: "200",
  slots: "G=2",
  scoring: "pts=1,ast=1.5",
  csv: "player,position,pts,ast\nP1,G,12,4\nP2,G,19,3\nP3,G,15,7\nP4,G,10,6\nP5,G,8,",
};
function number(text: string) {
  if (!/^-?\d+(\.\d+)?$/.test(text.trim()))
    throw Error("Use decimal numbers without separators.");
  return Number(text);
}
function pairs(text: string) {
  const entries = text.split(",").map((pair) => {
    const parts = pair.split("=");
    if (parts.length !== 2)
      throw Error("Use comma-separated names and values as in the example.");
    return { key: id.parse(parts[0].trim()), value: number(parts[1]) };
  });
  unique(entries.map((e) => e.key));
  return entries;
}
// This format only accepts identifiers and decimal stats. Never evaluate formulas.
function cells(row: string) {
  return row.split(",").map((s) => {
    const cell = s.trim();
    return /^"[^"]*"$/.test(cell) ? cell.slice(1, -1) : cell;
  });
}
export function prepareRoom(settings: typeof defaults) {
  const { name, sport, slots, teams, budget, csv, scoring } = settings;
  const lines = csv.trim().split(/\r?\n/);
  if (csv.length > 100000 || lines.length < 2 || lines.length > 601)
    throw Error(
      "Paste a header and up to 600 players, within 100,000 characters.",
    );
  const header = cells(lines[0]).map((s) => id.parse(s));
  unique(header);
  const rules = pairs(scoring).map(({ key, value }) => ({
    stat: key,
    points: value,
  }));
  const columns = ["player", "position", ...rules.map((r) => r.stat)];
  unique(columns);
  if (!columns.every((key) => header.includes(key)))
    throw Error(
      "Include player, position and a column for every scoring rule.",
    );
  const entries = lines.slice(1).map((line) => {
    const row = cells(line);
    if (row.length !== header.length)
      throw Error(
        "Each row must match the header. Commas within a cell are unsupported.",
      );
    const read = (key: string) => row[header.indexOf(key)];
    return {
      player: id.parse(read("player")),
      position: id.parse(read("position")),
      stats: rules.map(({ stat }) => ({
        stat,
        value: read(stat) === "" ? null : number(read(stat)),
      })),
    };
  });
  unique(entries.map((p) => p.player));
  const managers = teams.split(",").map((id) => id.trim());
  const roster = league.parse({
    version: 1,
    id: name,
    sport,
    teams: managers.map((id) => ({ id, name: id })),
    scoring: rules,
    roster: [],
  });
  if (managers.length < 2) throw Error("Enter at least two teams.");
  // Before a pick, all CSV players are candidates. Pass their IDs to the
  // scoring engine only, keeping the actual roster empty until assignment.
  const scores = projectedPoints(
    {
      ...roster,
      roster: entries.map((p) => ({
        team: managers[0],
        slot: p.player,
        player: p.player,
      })),
    },
    entries,
    rules,
  ).map((r) => r.summary);
  const missing = scores
    .filter((p) => p.League === null)
    .map((p) => ({ Player: p.Player, Issue: p["League status"] }));
  const players = scores.flatMap((p) =>
    p.League === null
      ? []
      : [{ player: p.Player, position: p.Position, projection: p.League }],
  );
  if (!players.length)
    throw Error("No complete projections. Check blank scoring columns.");
  const data = board(
    {
      league: name,
      sport,
      teams: managers,
      players,
      history: [],
      auction: { budget: number(budget), minimum: 1 },
      slots: pairs(slots).map(({ key, value }) => ({
        position: key,
        count: value,
      })),
    },
    roster,
  ).data;
  return { roster, missing, data };
}
export type Room = ReturnType<typeof prepareRoom>;
export function record(room: Room, pick?: Draft["history"][number]) {
  const history = pick
    ? [...room.data.history, pick]
    : room.data.history.slice(0, -1);
  return { ...room, data: board({ ...room.data, history }, room.roster).data };
}
export function scenario(room: Room, seed: number, teams: string[]) {
  const { data } = room;
  const selected = data.history.filter((p) => teams.includes(p.team));
  const slots = data.slots.flatMap((s, positionIndex) =>
    Array.from({ length: s.count }, (_, i) => ({
      slot: "slot" + positionIndex + "_" + i,
      accepts: [s.position],
    })),
  );
  const roster = selected.map(({ team, player }) => ({
    team,
    player,
    slot: player,
  }));
  const players = selected.map((s) => {
    const p = data.players.find((p) => p.player === s.player)!;
    return {
      player: s.player,
      positions: [p.position],
      deviation: Math.min(1000, Math.abs(p.projection) * 0.15),
      weeks: [p.projection],
    };
  });
  return bestBall({ ...room.roster, roster }, { seed, teams, slots, players });
}
export function explain(error: unknown) {
  if (error instanceof z.ZodError)
    return "Check IDs, projection bounds, positions and whole-dollar limits. Use letters, digits, underscores or hyphens for IDs.";
  return error instanceof Error ? error.message : "Check your draft settings.";
}
