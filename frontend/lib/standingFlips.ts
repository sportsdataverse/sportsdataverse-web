import { standings, leagueSample } from "./standings.ts";
import { flipBounds } from "./flipBounds.ts";
import { license } from "./publicData.ts";
import { SITE } from "./metadata.ts";
import { csv } from "./workspaceQuery.ts";

export const flipChoices = {
  swing: ["Reverse losses", "Reverse wins"],
  margin: ["1","2","3","5","10"],
  limit: ["1","2","3","5","10"],
  venue: ["Either","Home","Away"],
};

export function standingFlips(input: Parameters<typeof standings>[0]) {
  const source = input instanceof URLSearchParams ? input : new URLSearchParams();
  if (!(input instanceof URLSearchParams)) {
    for (const [key,value] of Object.entries(input)) {
      for (const v of [value].flat()) if (v!==undefined) source.append(key,v);
    }
  }
  const base = standings(source);
  if (!base || base.sample!=="All") return null;
  const settings = { swing:flipChoices.swing[0], margin:"5", limit:"3", venue:"Either" };
  const params = base.query();
  for (const key of Object.keys(settings) as (keyof typeof settings)[]) {
    const values = source.getAll(key);
    if (values.length>1) return null;
    settings[key] = values[0] ?? settings[key];
    if (!flipChoices[key].includes(settings[key])) return null;
    params.set(key,settings[key]);
  }
  const path = "/data/standings/flips?" + params;
  const sample = leagueSample(String(base.source.year),"All",base.through)!;
  const played = sample.games.filter(g=>g.date<=base.through);
  const team = base.focus.code, delta = settings.swing===flipChoices.swing[0] ? 1 : -1;
  const scope = played.filter(g=>g.code===team && (settings.venue==="Either" || settings.venue===g.side));
  const eligible = scope.filter(g=>Math.sign(g.allowed-g.scored)===delta && Math.abs(g.allowed-g.scored)<=+settings.margin)
    .map(g=>({ ...g, gap:Math.abs(g.allowed-g.scored) }))
    .sort((a,b)=>a.gap-b.gap || a.date.localeCompare(b.date) || a.ref.localeCompare(b.ref));
  const clubs = [...new Set(played.map(g=>g.code))].map(code=>{
    const games = played.filter(g=>g.code===code);
    const units = games.reduce((n,g)=>n+1+Math.sign(g.scored-g.allowed),0);
    return { code, units, count:games.length };
  });
  const focus = clubs.find(c=>c.code===team);
  const min = +base.min;
  const steps = !focus || focus.count<min ? [] : Array.from({length:Math.min(+settings.limit,eligible.length)+1},(_,i)=>{
    const changed = eligible.slice(0,i);
    const units = focus.units + 2*delta*i;
    const table = clubs.filter(c=>c.count>=min).map(c=>{
      const shift = c===focus ? delta*i : -delta*changed.filter(g=>g.opponent===c.code).length;
      return { ...c, shift, adjusted:c.units + 2*shift };
    });
    const rank = 1+table.filter(c=>c.adjusted*focus.count>units*c.count).length;
    const tied = table.filter(c=>c.code!==team && c.adjusted*focus.count===units*c.count).map(c=>c.code);
    const bounds = flipBounds(clubs,eligible,focus,delta,i,min);
    return { i, rank, tied, rate:units/(2*focus.count), refs:changed.map(g=>g.ref), ...bounds };
  });
  return { base, settings, scope:scope.length, eligible, steps, path, params, delta };
}

export function flipCsv(input:URLSearchParams) {
  const report = standingFlips(input);
  if (!report?.steps.length) return null;
  const { base, settings, steps, eligible, path } = report;
  const source = { season:base.source.year, through:base.through, team:base.focus.code, games:base.focus.count,
    minimum_games:base.min, ...settings, goal:base.goal, source:base.source.url, sha256:base.source.sha256,
    report:SITE+path, attribution:"ESPN via SportsDataverse", license };
  const mode = input.getAll("export");
  if (mode.length!==1) return null;
  if (mode[0]==="games" && eligible.length) return csv(eligible.map((g,i)=>({
    ...source, date:g.date, ref:g.ref, opponent:g.opponent, side:g.side, scored:g.scored, allowed:g.allowed,
    gap:g.gap, closest_order:i+1, selected:i<steps.length-1,
  })));
  if (mode[0]!=="ranks") return null;
  return csv(steps.map(s=>({
    ...source, reversed:s.i, win_fraction:s.rate, closest_rank:s.rank, tied_with:s.tied.join(" "),
    closest_games:s.refs.join(" "), best_rank:s.best.rank, best_games:s.best.refs.join(" "),
    worst_rank:s.worst.rank, worst_games:s.worst.refs.join(" "),
  })));
}
