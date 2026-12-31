export const templates = {
  "2-2-1": [2,2,1],
  "3-1-1": [3,1,1],
  "1-3-1": [1,3,1],
  "2-3-0": [2,3,0],
  "2-1-2": [2,1,2],
};
export type Pattern = keyof typeof templates;
const roles = ["G","F","C"];

// A listing eligible for multiple roles may fill only one slot. For
// identical slots of each role, Hall's condition needs at most seven
// checks: for every subset of roles, enough distinct eligible listings
// must exist to cover all of its slots. The largest deficit is the
// minimum number of unrestricted additional listings needed.
export function roleCapacity(labels:readonly string[], pattern:Pattern, units:number) {
  const needs = templates[pattern];
  const groups = Array.from({length:7},(_,i)=>i+1).flatMap(mask=>{
    const subset = roles.filter((_,j)=>mask & (1<<j));
    if (needs.some((v,j)=>!v && subset.includes(roles[j]))) return [];
    const slots = needs.reduce((total,v,j)=>total+(subset.includes(roles[j]) ? v : 0),0);
    const available = labels.filter(label=>subset.some(role=>label.includes(role))).length;
    const required = slots*units;
    return [{ roles:subset.join("+"), required, available, balance:available-required,
      fullUnits:Math.floor(available/slots) }];
  });
  const capacity = Math.min(...groups.map(g=>g.fullUnits));
  const margin = Math.min(...groups.map(g=>g.balance));
  const tightest = groups.filter(g=>g.balance===margin).map(g=>g.roles).join(", ");
  return { groups, capacity, tightest, shortage:Math.max(0,-margin),
    // Removing one more than the smallest surplus breaks that subset.
    removals:margin>=0 ? margin+1 : null, covered:margin>=0 };
}
