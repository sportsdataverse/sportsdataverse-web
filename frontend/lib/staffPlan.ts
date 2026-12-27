import { z } from "zod";

const id = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/);
const name = z.string().trim().min(1).max(100);
export const positions = ["PG", "SG", "SF", "PF", "C"] as const;
const player = z.object({
  id, name, position: z.enum(positions), origin: z.enum(["roster", "transfer"]),
  eligible: z.boolean(), requested: z.number().int().min(1).max(40),
  capacity: z.number().int().min(1).max(40), observed: z.number().min(0).max(65).nullable(),
  fit: z.number().min(0).max(100).nullable(),
});
const level = z.number().int().min(1).max(5);
const fitReport = z.object({
  approved: z.literal(true), athlete: id, preferredLevel: level, asOf: z.iso.date(),
  programs: z.array(z.object({
    name, position: z.enum(positions), openings: z.number().int().min(0).max(40),
    estimatedMinutes: z.number().min(0).max(40), level,
    transfers: z.number().int().min(0).max(500), seasons: z.number().int().min(1).max(20),
  })).min(1).max(50),
});
const duration = z.number().int().min(0).max(40);
const rotation = z.object({
  approved: z.literal(true), units: z.array(z.object({
    players: z.array(id).length(5), minutes: duration,
  })).min(1).max(30),
  completed: z.object({
    approved: z.literal(true), final: z.literal(true), game: id, asOf: z.iso.date(),
    minutes: z.array(z.object({ player: id, value: z.number().min(0).max(40) })).min(5).max(40),
  }).optional(),
});
export const allocation = z.strictObject({ version: id, minutes: z.array(duration).min(1).max(30) });

const snapshot = z.object({
  approved: z.literal(true), organization: name, report: z.uuid(), teamId: name, league: z.enum(["mbb", "wbb"]),
  season: z.number().int(), asOf: z.iso.date(), version: id, modelVersion: id,
  players: z.array(player).min(5).max(40),
  fits: z.array(fitReport).max(40).optional(),
  rotation: rotation.optional(),
});

export const alternative = z.strictObject({
  version: id, active: z.array(id).max(40),
});

type Scope = { organization: string; id: string; teamId: string; league: string; season: number };
type Player = z.infer<typeof player>;

// One regulation game. Distribute a position's 40 minutes one minute at a
// time by requested share, subject to each eligible player's approved cap.
function projection(players: Player[], active: Set<string>) {
  const minutes = new Map<string, number>();
  const needs = positions.map(Position => {
    const group = players.filter(p => active.has(p.id) && p.position === Position);
    const requested = group.reduce((sum, p) => sum + p.requested, 0);
    let open = 40;
    while (open) {
      let best: Player | undefined, weight = 0;
      for (const p of group) {
        const assigned = minutes.get(p.id) ?? 0;
        if (assigned >= p.capacity) continue;
        const next = p.requested / (assigned + 1);
        if (next > weight) { best = p; weight = next; }
      }
      if (!best) break;
      minutes.set(best.id, (minutes.get(best.id) ?? 0) + 1);
      open--;
    }
    return { Position, Eligible: group.length, Requested: requested, Open: open,
      "Over budget": Math.max(0, requested - 40, group.reduce((sum, p) => sum + Math.max(0, p.requested - p.capacity), 0)) };
  });
  const rows = players.filter(p => active.has(p.id)).map(p => {
    const assigned = minutes.get(p.id) ?? 0;
    return {
      Player: p.name, Position: p.position, Origin: p.origin, "Observed MPG": p.observed,
      "Projected MPG": assigned, Role: assigned >= 20 ? "Primary" : assigned ? "Reserve" : "Depth",
      "Transfer fit": p.origin === "transfer" ? p.fit : null,
    };
  });
  const unassigned = needs.reduce((n, row) => n + row.Open, 0);
  const retained = players.filter(p => p.origin === "roster").reduce((n, p) => n + (minutes.get(p.id) ?? 0), 0);
  return { rows, needs, unassigned, continuity: retained / 2 };
}

// These are preference points, never probability or a player valuation.
// Each component is shown so a member can reproduce the ordering.
function rankFit(item: z.infer<typeof fitReport>, player: Player) {
  const rows = item.programs.map(program => {
    const minutes = program.estimatedMinutes;
    const roles = program.openings ? 25 : 0;
    const level = 20 - 5 * Math.abs(program.level - item.preferredLevel);
    const history = Math.min(15, 5 * program.transfers / program.seasons);
    return {
      Program: program.name, Score: +(minutes + roles + level + history).toFixed(2),
      Openings: program.openings, "Estimated MPG": minutes, Level: program.level,
      Transfers: program.transfers, Seasons: program.seasons,
      Explanation: `${minutes} minutes + ${roles} role + ${level} level + ${+history.toFixed(2)} history`,
    };
  }).sort((a,b) => b.Score - a.Score || a.Program.localeCompare(b.Program));
  return { athlete: player.name, position: player.position, observed: player.observed,
    preferredLevel: item.preferredLevel, asOf: item.asOf, rows };
}

function rotationFor(source: z.infer<typeof rotation>, players: Player[], asOf: string) {
  const roster = new Map(players.filter(p => p.origin === "roster").map(p => [p.id, p]));
  const { units, completed } = source;
  if (units.some(u => new Set(u.players).size !== 5 || u.players.some(id => !roster.has(id))) ||
      new Set(units.map(u => [...u.players].sort().join("/"))).size !== units.length) return null;
  const actual = new Map(completed?.minutes.map(m => [m.player, m.value]));
  if (completed && (completed.asOf > asOf || actual.size !== completed.minutes.length ||
      completed.minutes.some(m => !roster.has(m.player)) ||
      Math.abs(completed.minutes.reduce((n,m) => n + m.value, 0) - 200) > 0.01)) return null;
  function compare(minutes: number[]) {
    if (minutes.length !== units.length || minutes.reduce((a,b) => a + b, 0) !== 40) return null;
    const planned = new Map<string, number>();
    for (const [index, unit] of units.entries()) {
      for (const player of unit.players) {
        const next = (planned.get(player) ?? 0) + minutes[index];
        if (next > roster.get(player)!.capacity) return null;
        planned.set(player, next);
      }
    }
    return Array.from(roster.values(), p => {
      const target = planned.get(p.id) ?? 0, observed = actual.get(p.id);
      return { Player: p.name, Capacity: p.capacity, Planned: target, Final: observed ?? null,
        "Final − planned": observed === undefined ? null : +(observed - target).toFixed(2) };
    });
  }
  const rows = compare(units.map(u => u.minutes));
  if (!rows) return null;
  return {
    compare,
    initial: {
      rows, game: completed?.game, asOf: completed?.asOf,
      units: units.map(u => ({ names: u.players.map(id => roster.get(id)!.name).join(" · "), minutes: u.minutes })),
    },
  };
}

export function planFor(raw: unknown, scope: Scope, modelVersion: string, today: string) {
  const parsed = snapshot.safeParse(raw);
  if (!parsed.success) return null;
  const s = parsed.data;
  if (s.organization !== scope.organization || s.report !== scope.id || s.league !== scope.league ||
      s.teamId !== scope.teamId || s.season !== scope.season || s.asOf > today || s.modelVersion !== modelVersion ||
      new Set(s.players.map(p => p.id)).size !== s.players.length) return null;
  const eligible = s.players.filter(p => p.eligible);
  const fits = [];
  for (const item of s.fits ?? []) {
    const athlete = eligible.find(p => p.id === item.athlete);
    if (!athlete || item.asOf > s.asOf || item.programs.some(p => p.position !== athlete.position) ||
        new Set(item.programs.map(p => p.name.toLowerCase())).size !== item.programs.length) return null;
    fits.push(rankFit(item, athlete));
  }
  if (new Set(s.fits?.map(item => item.athlete)).size !== fits.length) return null;
  const rotation = s.rotation && rotationFor(s.rotation, eligible, s.asOf);
  if (s.rotation && !rotation) return null;
  const baseline = new Set(eligible.filter(p => p.origin === "roster").map(p => p.id));
  return {
    details: {
      asOf: s.asOf, version: s.version, model: s.modelVersion, fits, rotation: rotation?.initial,
      choices: eligible.map(p => ({ id: p.id, name: p.name, position: p.position, origin: p.origin })),
      baseline: projection(eligible, baseline),
    },
    rotate(input: z.infer<typeof allocation>) {
      return input.version === s.version && rotation ? rotation.compare(input.minutes) : null;
    },
    calculate(input: z.infer<typeof alternative>) {
      const active = new Set(input.active);
      if (input.version !== s.version || active.size !== input.active.length ||
          input.active.some(id => !eligible.some(p => p.id === id))) return null;
      return projection(eligible, active);
    },
  };
}

export type Plan = NonNullable<ReturnType<typeof planFor>>["details"];
