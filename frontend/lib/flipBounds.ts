// For a fixed budget the focus team's final rate is known. Each other
// team contributes either zero or one to the count strictly above it.
// League games are disjoint by opponent, so a single path per cost and
// extremum suffices. Nonqualifiers can still absorb a reversal.
type Club = { code:string; units:number; count:number };
type Choice = { ref:string; opponent:string };
type Path = { rank:number; refs:string[] };

export function flipBounds(clubs:Club[], eligible:Choice[], focus:Club, delta:number, budget:number, min:number) {
  const score = focus.units + 2*delta*budget;
  function solve(direction:number) {
    let best = new Map<number,Path>([[0,{ rank:1, refs:[] }]]);
    for (const c of clubs) {
      if (c.code===focus.code) continue;
      const options = eligible.filter(g=>g.opponent===c.code);
      const next = new Map<number,Path>();
      for (const [used, path] of best) {
        for (let i=0; i<=Math.min(budget-used,options.length); i++) {
          const higher = c.count>=min && (c.units - 2*delta*i)*focus.count > score*c.count;
          const rank = path.rank + Number(higher);
          const current = next.get(used+i);
          if (!current || direction*(rank-current.rank)>0) {
            next.set(used+i,{ rank, refs:[...path.refs,...options.slice(0,i).map(g=>g.ref)] });
          }
        }
      }
      best = next;
    }
    return best.get(budget)!;
  }
  return { best:solve(-1), worst:solve(1) };
}
