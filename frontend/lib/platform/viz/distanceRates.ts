import { leagueRateAt, pct, type CurveRow, type MadeKind } from "./shotBins.ts";
import { kernelSmooth, type DistRow } from "./shotStats.ts";

export const CURVE_SIGMA = 0.9;

export function distanceRates(rows: readonly DistRow[], step: number, kind: MadeKind, curve: readonly CurveRow[] | null) {
  const counts = rows.map(r=>r.n);
  const smooth = (field:"made"|"sumXg") =>
    kernelSmooth(rows.map(r=>r.n ? r[field]/r.n : 0),counts,CURVE_SIGMA);
  const player = smooth("made");
  const expected = kind==="FG" ? null : smooth("sumXg");
  const half = Math.ceil(3*CURVE_SIGMA);
  return rows.map((r,i)=>{
    const n = counts.slice(Math.max(0,i-half),i+half+1).reduce((sum,v)=>sum+v,0);
    const rate = n ? player[i] : null;
    const reference = expected ? (n ? expected[i] : null) : curve ? leagueRateAt(curve,r.lo+step/2) : null;
    const baseline = reference !== null && reference >= 0 && reference <= 1 ? reference : null;
    const gap = rate === null || baseline === null ? null : (rate-baseline)*100;
    return { rate, baseline, gap, n };
  });
}

export function rateLabel(d: ReturnType<typeof distanceRates>[number], kind: MadeKind) {
  const display = (v:number|null) => v === null ? "unavailable" : pct(v);
  const benchmark = kind==="FG" ? "League" : "Expected goals per shot";
  return [
    "Smoothed player " + display(d.rate),
    d.n + (d.n===1 ? " nearby attempt" : " nearby attempts"),
    benchmark + " " + display(d.baseline),
    d.gap===null ? "Gap unavailable" : "Gap " + Number(d.gap.toFixed(1)) + " percentage points",
  ].join(" · ");
}
