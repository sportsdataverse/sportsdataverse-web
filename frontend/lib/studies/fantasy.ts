import { z } from "zod";
import {
  activeRosters,
  bestLineup,
  id,
  lineupSchema,
  weeklyPlayer,
  unique as distinct,
} from "../fantasyLineup.ts";
import type { League } from "../leagueImport.ts";
import { study, unique, time, round } from "./shared.ts";

const slot = { slot: "Active", accepts: ["Any"] };
const schedule = z.strictObject({
  slots: lineupSchema.shape.slots,
  players: z
    .array(weeklyPlayer.pick({ player: true, positions: true }))
    .min(1)
    .max(600),
  games: z
    .array(
      z.strictObject({
        date: z.iso.date(),
        player: id,
        postponed: z.boolean(),
      }),
    )
    .min(1)
    .max(3000),
});
export function playoffStarts(league: League) {
  const players = league.roster.map(({ player }) => ({
    player,
    positions: ["Any"],
  }));
  return study(
    "Compare playoff starts",
    "Hobby",
    "Use one approved schedule entry per player and game date. Include a postponed game on its original date and add a new entry on the date it is played. Set the active slots and eligible positions. Unused includes players blocked by position limits. The generated example uses fictional dates.",
    schedule,
    {
      slots: [slot],
      players,
      games: players.map((p) => ({
        player: p.player,
        date: "2025-03-14",
        postponed: false,
      })),
    },
    (input) => {
      if (league.sport !== "nba") throw Error("Choose an NBA league.");
      const teams = [...new Set(league.roster.map((r) => r.team))];
      const squads = activeRosters(
        league,
        {
          slots: input.slots,
          players: input.players.map((r) => ({ ...r, points: 1, bye: false })),
        },
        teams,
      );
      const known = new Set(players.map((p) => p.player));
      const dates = new Set(input.games.map((g) => g.date));
      if (dates.size > 45 || input.games.some((g) => !known.has(g.player)))
        throw Error("Include only rostered players and up to 45 dates.");
      unique(input.games, (g) => g.date + "|" + g.player);
      const rows = [...dates].sort().flatMap((date) => {
        const day = new Set(
          input.games
            .filter((g) => g.date === date && !g.postponed)
            .map((g) => g.player),
        );
        return squads.map((s, i) => {
          const playing = s.filter((p) => day.has(p.player));
          const { assigned, bench } = bestLineup(playing, input.slots);
          return {
            Date: date,
            Team: teams[i],
            Scheduled: playing.length,
            Starts: assigned.size,
            Unused: bench.length,
            Starters: Array.from(
              assigned.entries(),
              ([slot, p]) => slot + " " + p.player,
            ).join(", "),
            Bench: bench.map((p) => p.player).join(", "),
          };
        });
      });
      const totals = teams.map((Team) => {
        const byTeam = rows.filter((r) => r.Team === Team);
        return {
          Team,
          Starts: byTeam.reduce((n, r) => n + r.Starts, 0),
          Unused: byTeam.reduce((n, r) => n + r.Unused, 0),
          "Congested days": byTeam.filter((r) => r.Unused > 0).length,
        };
      });
      return {
        note:
          input.games.filter((g) => g.postponed).length +
          " postponed entries excluded. Starters show one legal allocation, with no duplicate starts.",
        tables: [
          { title: "Window totals", rows: totals },
          { title: "Daily lineups", rows },
        ],
      };
    },
  );
}

const score = weeklyPlayer.shape.points.nullable();
const window = z.strictObject({
  cutoff: time,
  send: z.tuple([id, id]),
  slots: lineupSchema.shape.slots,
  weeks: z
    .array(
      z.strictObject({
        date: z.iso.date(),
        players: z
          .array(
            z.strictObject({
              player: id,
              positions: weeklyPlayer.shape.positions,
              published: time.nullable(),
              projection: score,
              actual: score,
            }),
          )
          .max(600),
      }),
    )
    .min(1)
    .max(22),
});
export function tradeReplay(league: League) {
  const first = league.roster[0],
    second = league.roster.find((p) => p.team !== first.team);
  if (!first || !second) throw Error("Two rostered teams required.");
  const players = league.roster
    .filter((p) => [first.team, second.team].includes(p.team))
    .map(({ player }, i) => ({
      player,
      positions: ["Any"],
      published: "2025-10-01T00:00:00Z",
      projection: 10 + i,
      actual: 20 - i,
    }));
  return study(
    "Replay a trade",
    "Developer",
    "Use the original rosters and one outgoing player per side. Enter each weekly score under league rules, with position eligibility frozen at the trade. Use zero for a confirmed inactive player and null for unknown points. Missing, late or undated projections exclude both teams for that week. Actuals use best legal lineups in hindsight. Example scores are fictional.",
    window,
    {
      cutoff: "2025-10-02T00:00:00Z",
      send: [first.player, second.player],
      slots: [slot],
      weeks: [{ date: "2025-10-03", players }],
    },
    (input) => {
      const { send, cutoff, weeks, slots } = input;
      distinct(league.roster.map((r) => r.player));
      const owners = new Map(league.roster.map((r) => [r.player, r.team]));
      const teams = send.map((player) => owners.get(player) ?? "");
      if (!teams[0] || !teams[1] || teams[0] === teams[1])
        throw Error("Choose two players from different teams.");
      distinct(slots.map((s) => s.slot));
      distinct(weeks.map((w) => w.date));
      const size = league.roster.filter((r) => teams.includes(r.team)).length;
      const frozenPositions = new Map<string, string>();
      const rows = weeks.flatMap(({ date, players }) => {
        if (date <= cutoff.slice(0, 10))
          throw Error("Enter weeks beginning after the trade date.");
        distinct(players.map((p) => p.player));
        if (players.some((p) => !teams.includes(owners.get(p.player) ?? "")))
          throw Error("Include only players from the two selected teams.");
        for (const p of players) {
          const eligible = [...p.positions].sort().join("|");
          if (
            frozenPositions.has(p.player) &&
            frozenPositions.get(p.player) !== eligible
          )
            throw Error("Freeze position eligibility at the trade date.");
          frozenPositions.set(p.player, eligible);
        }
        const incomplete = players.length !== size;
        function delta(team: string, key: "projection" | "actual") {
          if (
            incomplete ||
            players.some(
              (p) =>
                p[key] === null ||
                (key === "projection" &&
                  (!p.published || p.published > cutoff)),
            )
          )
            return null;
          function total(traded: boolean) {
            const squad = players
              .filter(
                (p) =>
                  (owners.get(p.player) === team) !==
                  (traded && send.includes(p.player)),
              )
              .map((p) => ({
                player: p.player,
                positions: p.positions,
                points: p[key]!,
                bye: false,
              }));
            return bestLineup(squad, slots).points;
          }
          const original = total(false),
            swapped = total(true);
          return original === null || swapped === null
            ? null
            : round(swapped - original);
        }
        return teams.map((Team) => ({
          Team,
          Week: date,
          Forecast: delta(Team, "projection"),
          Realized: delta(Team, "actual"),
        }));
      });
      const summary = teams.map((Team) => {
        const pairs = rows.filter(
          (r) => r.Team === Team && r.Forecast !== null && r.Realized !== null,
        );
        return {
          Team,
          Compared: pairs.length,
          Excluded: weeks.length - pairs.length,
          Forecast: pairs.length
            ? round(pairs.reduce((n, r) => n + r.Forecast!, 0))
            : null,
          Realized: pairs.length
            ? round(pairs.reduce((n, r) => n + r.Realized!, 0))
            : null,
        };
      });
      return {
        note: "Positive values favor trading. Totals cover paired weeks only. Missing inputs or unfilled lineups leave that comparison blank.",
        tables: [
          { title: "Net points from trade", rows: summary },
          { title: "Weekly changes", rows },
        ],
      };
    },
  );
}
