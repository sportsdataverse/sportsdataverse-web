type Game = { ref:string; date:string; side:string; margin:number; points:number; allowed:number; daysOff:number|null };
const result = (v:number) => v>0?"W":v<0?"L":"T";

export function restPairs<T extends Game>(schedule:T[], selected:T[]) {
  const refs = new Set(selected.map(g => g.ref));
  const pairs = schedule.flatMap((g,i) => {
    if (!i || !refs.has(g.ref)) return [];
    const before = schedule[i-1];
    return [{ before, game:g, transition:before.side+" to "+g.side,
      scoring:g.points-before.points, defending:before.allowed-g.allowed,
      change:g.margin-before.margin, outcome:result(before.margin)+" to "+result(g.margin) }];
  });
  function summarize(rows:typeof pairs) {
    const mean = (key:"scoring"|"defending"|"change") =>
      rows.length ? rows.reduce((n,r)=>n+r[key],0)/rows.length : null;
    return { count:rows.length, scoring:mean("scoring"), defending:mean("defending"), change:mean("change"),
      improved:rows.filter(p=>p.change>0).length, flat:rows.filter(p=>p.change===0).length,
      rebounds:rows.filter(p=>p.outcome==="L to W").length, reversals:rows.filter(p=>p.outcome==="W to L").length };
  }
  const transitions = [...new Set(pairs.map(p=>p.transition))].map(label=>({
    label, ...summarize(pairs.filter(p=>p.transition===label)),
  }));
  return { pairs, total:summarize(pairs), transitions, missing:selected.length-pairs.length };
}
