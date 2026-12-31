import { tally, type Line } from "./standings.ts";

export const venues = ["Any", "Same role"];
export const rests = ["Any", "Same band", "Consecutive", "Rested"];
export const strengths = ["All records", ".500 or better", "Below .500"];

export function pairRules(read: (key: string, fallback: string) => string | null, first: string, through: string) {
  const from = read("from", "");
  const venue = read("venue", venues[0]), rest = read("rest", rests[0]), strength = read("strength", strengths[0]);
  const days = read("days", "30");
  if (!venue || !venues.includes(venue) || !rest || !rests.includes(rest) || !strength || !strengths.includes(strength)
    || !days || !/^(0|[1-9]\d{0,2})$/.test(days) || +days > 366
    || from === null || (from && (!/^\d{4}-\d\d-\d\d$/.test(from) || from < first || from > through ||
      !Number.isFinite(Date.parse(from)) || new Date(from).toISOString().slice(0,10) !== from))) return null;
  return { from, venue, rest, strength, days };
}

type Rules = NonNullable<ReturnType<typeof pairRules>>;
const distance = (a: Line, b: Line) => Math.abs(Date.parse(a.date) - Date.parse(b.date)) / 86_400_000;
type Game = Line & { rest: string };
const key = (a: Game, b: Game) => [a.ref, b.ref].sort().join("|");

// Rest always uses the full archive chronology, even for filtered or partial seasons.
export function pairGames(rows: {code: string; a: Line[]; b: Line[]}[], all: Line[], through: string, rules: Rules) {
  const previous = new Map<string, Line>();
  const bands = new Map<string, string>();
  const season = new Map<string, Line[]>();
  for (const game of all) {
    if (game.date > through) break;
    const prior = previous.get(game.code);
    const days = prior ? distance(prior, game) : 0;
    bands.set(game.code + game.ref, !days ? "Unknown" : days === 1 ? "Consecutive" : "Rested");
    previous.set(game.code, game);
    const log = season.get(game.code) ?? [];
    log.push(game);
    season.set(game.code, log);
  }
  const excluded = new Map<string, number>();
  function omit(reason: string) {
    excluded.set(reason, (excluded.get(reason) ?? 0) + 1);
    return [];
  }
  const pairs: { a: Game; b: Game; days: number }[] = [];
  const sample: Game[] = [];
  for (const row of rows) {
    const rate = tally(season.get(row.code) ?? []).rate;
    function eligible(g: Line) {
      if (g.date < rules.from) return omit("Before start");
      if (rules.strength !== "All records" && (rate === null || (rate >= 0.5) !== (rules.strength === ".500 or better"))) {
        return omit("Outside opponent group");
      }
      const rest = bands.get(g.code + g.ref) ?? "Unknown";
      if (rules.rest !== "Any" && (rest === "Unknown" || (rules.rest !== "Same band" && rest !== rules.rest))) {
        return omit("Outside rest band or unknown");
      }
      return [{ ...g, rest }];
    }
    const left = row.a.flatMap(eligible), right = row.b.flatMap(eligible);
    sample.push(...left, ...right);
    const venue = (a: Game, b: Game) => rules.venue === "Any" || a.side === b.side;
    const rest = (a: Game, b: Game) => rules.rest !== "Same band" || a.rest === b.rest;
    const edges = left.flatMap(a => right.filter(b => venue(a,b) && rest(a,b))
      .map(b => ({ a, b, days: distance(a,b) }))).filter(p => p.days <= +rules.days);
    // Nearest available first, with a direction-independent tie break.
    edges.sort((x,y) => x.days - y.days || key(x.a,x.b).localeCompare(key(y.a,y.b)));
    const used = new Set<string>();
    for (const edge of edges) {
      if (used.has(edge.a.ref) || used.has(edge.b.ref)) continue;
      used.add(edge.a.ref);
      used.add(edge.b.ref);
      pairs.push(edge);
    }
    function explain(g: Game, other: Game[]) {
      if (used.has(g.ref)) return;
      if (!other.length) return omit("No eligible counterpart");
      const location = other.filter(h => venue(g,h));
      if (!location.length) return omit("Venue mismatch");
      const rested = location.filter(h => rest(g,h));
      if (!rested.length) return omit("Rest mismatch");
      return omit(rested.some(h => distance(g,h) <= +rules.days) ? "Counterpart already paired" : "Beyond day limit");
    }
    left.forEach(g => explain(g, right));
    right.forEach(g => explain(g, left));
  }
  const gap = pairs.length ? pairs.reduce((sum,{a,b}) => sum+a.scored-a.allowed-b.scored+b.allowed,0) / pairs.length : null;
  return { pairs, excluded, sample, gap };
}
