type Game = { opponent:string; side:string; rest:string; margin:number; points:number; allowed:number };
export const matchBy = ["Opponent","Designation","Opponent and designation","Designation and rest"];

// Each pool is chronological. For each game from the pivot onward, take
// the nearest unused pre-pivot game with the same matching features.
export function splitPairs<T extends Game>(before:T[],after:T[],basis:string) {
  const key=(g:T)=> {
    if (basis==="Opponent") return g.opponent;
    if (basis==="Designation") return g.side;
    if (basis==="Designation and rest") return g.rest==="Unknown" ? null : JSON.stringify([g.side,g.rest]);
    return JSON.stringify([g.opponent,g.side]);
  };
  const pools=new Map<string,T[]>();
  for (const g of before) {
    const label=key(g);
    if (label===null) continue;
    const pool=pools.get(label) ?? [];
    pool.push(g);
    pools.set(label,pool);
  }
  const pairs=after.flatMap(g=>{
    const label=key(g);
    const prior=label===null ? undefined : pools.get(label)?.pop();
    if (!prior) return [];
    return [{prior,game:g, change:g.margin-prior.margin,
      scoring:g.points-prior.points, prevention:prior.allowed-g.allowed}];
  });
  const mean=(field:"change"|"scoring"|"prevention")=>
    pairs.length ? pairs.reduce((n,p)=>n+p[field],0)/pairs.length : null;
  return {pairs,basis, change:mean("change"), scoring:mean("scoring"), prevention:mean("prevention"),
    improved:pairs.filter(p=>p.change>0).length, flat:pairs.filter(p=>p.change===0).length,
    unusedBefore:before.length-pairs.length, unusedAfter:after.length-pairs.length};
}
