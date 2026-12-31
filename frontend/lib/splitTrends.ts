import type { restReport } from "./restReport.ts";

export const trendChoices = ["Margin", "Scored", "Allowed", "Win credit", "Rest advantage"];
type Game = NonNullable<ReturnType<typeof restReport>>["rows"][number];
type Observation = { day:number; value:number; ref:string };

function read(g: Game, measure: string) {
  switch (measure) {
    case "Margin": return g.margin;
    case "Scored": return g.points;
    case "Allowed": return g.allowed;
    case "Win credit": return g.margin > 0 ? 100 : g.margin < 0 ? 0 : 50;
    case "Rest advantage": return g.diff;
    default: throw Error("Unknown measure");
  }
}

// Center days at the sample mean to keep the intercept independent of the
// archive's epoch. A slope requires at least three games and distinct dates.
function weekly(points: Observation[]) {
  if (points.length < 3) return null;
  const day = points.reduce((s,g)=>s+g.day,0)/points.length;
  const mean = points.reduce((s,g)=>s+g.value,0)/points.length;
  const spread = points.reduce((s,g)=>s+(g.day-day)**2,0);
  return spread ? 7*points.reduce((s,g)=>s+(g.day-day)*(g.value-mean),0)/spread : null;
}

export function splitTrend(games: Game[], measure: string) {
  const rows = games.map(g=>({
    date:g.date, day:Date.parse(g.date)/86_400_000, value:read(g,measure), ref:g.ref, opponent:g.opponent,
  }));
  const known = rows.filter(g=>g.value !== null).map(g=>({...g,value:g.value!}));
  const slope = weekly(known);
  const slopes = slope === null ? [] : known.flatMap((g,i)=>known.slice(i+1)
    .filter(h=>h.day!==g.day).map(h=>7*(h.value-g.value)/(h.day-g.day))).sort((a,b)=>a-b);
  const median = slopes.length ?
    (slopes[Math.floor((slopes.length-1)/2)] + slopes[Math.floor(slopes.length/2)]) / 2 : null;
  const omissions = slope === null ? [] : known.flatMap((g,i)=>{
    const reduced = weekly(known.filter((_,j)=>i!==j));
    return reduced === null ? [] : [{ ...g, reduced, change:reduced-slope }];
  }).sort((a,b)=>Math.abs(b.change)-Math.abs(a.change)||a.ref.localeCompare(b.ref));
  const direction = measure === "Allowed" ? -1 : 1;
  const unit = measure === "Win credit" ? "percentage points" : measure === "Rest advantage" ? "days" : "points";
  return {
    rows, direction, unit,
    summary: {
      selected:games.length, measured:known.length, missing:games.length-known.length,
      first_known:known[0]?.date ?? null, last_known:known.at(-1)?.date ?? null,
      units_per_week:unit, favorable:direction === 1 ? "Higher" : "Lower",
      weekly_slope:slope, favorable_weekly_slope:slope === null ? null : direction*slope,
      median_pair_slope:median, usable_pairs:slopes.length, most_influential:omissions[0]?.ref ?? null,
      weekly_without:omissions[0]?.reduced ?? null, shift_without:omissions[0]?.change ?? null,
    },
    influence:omissions[0],
  };
}
