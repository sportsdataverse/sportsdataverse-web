import { squarebin } from "@sportsdataverse/sdvplot/bins";
import { divergingSlot, sequentialSlot, type ChartSlot } from "../chartTokens.ts";
import { COURT, RINK, RINK_GOAL_Y, type Shot } from "./surfaces.ts";

// Feet relative to the hoop or goal. Offsetting the grid vertically keeps
// edge-cell centres inside the playing surface, even for one-shot marks.
// Court: 17 columns × 16 rows. Rink: 15 × 18. Both fit the 300-mark limit.
export const SHOT_GRID = {
  court: { side: 3, originY: -1 },
  rink: { side: 5.75, originY: 2 },
} as const;

/** One bin: its centre in feet, how many shots fell in it, how many were
 *  made (goals, on a rink), and the sums behind the readout's mean distance
 *  and the hockey colouring (a shot without `xg` adds 0). */
export type ShotBin = { cx: number; cy: number; n: number; made: number; sumDist: number; sumXg: number };

/** What `binSlot` and `readoutText` read: a square bin, a zone, a distance bin or
 *  a butterfly side (shotStats.ts) all carry these four. */
export type BinStats = Pick<ShotBin, "n" | "made" | "sumDist" | "sumXg">;

/** sdvplot-js assigns each edge to the cell with the higher coordinate. */
export function shotBins(shots: readonly Shot[], surface: keyof typeof SHOT_GRID): ShotBin[] {
  const { side, originY } = SHOT_GRID[surface];
  return squarebin(shots, { side, x: s => s.x, y: s => s.y - originY }).map(cell => {
    let made = 0;
    let sumDist = 0;
    let sumXg = 0;
    for (const s of cell) {
      if (s.made) made++;
      sumDist += s.dist;
      sumXg += s.xg ?? 0;
    }
    return { cx: cell.x, cy: cell.y + originY, n: cell.length, made, sumDist, sumXg };
  });
}

/** Fraction of the cell side. Single shots remain visible below the
 *  30% floor for repeated shots. Use all bins for the scale before filtering. */
export function squareScale(n: number, max: number): number {
  if (n < 1) return 0;
  if (n === 1) return 0.18;
  return 0.3 + 0.7 * Math.sqrt((n - 1) / (max - 1));
}

/** What a made shot is: a field goal (hoops) or a goal (hockey). */
export type MadeKind = "FG" | "goals";

/** |goals − xG| per shot at which a rink bin reads one, two or three steps from expected. */
export const XG_CUTS = [0.02, 0.05, 0.1] as const;

/** |FG% − the league's FG% at that distance| at which a court bin reads one,
 *  two or three steps from the league: ±3, ±6, ±9 percentage points. */
export const LEAGUE_CUTS = [0.03, 0.06, 0.09] as const;

/** One bucket of a league's F4 `fg_pct_by_shot_distance` curve
 *  (`/v1/{schema}/metric_curves?entity_type=league`): feet [x_lo, x_hi)
 *  and the league's made rate there. */
export type CurveRow = { x_lo: number; x_hi: number; rate: number };

/** The league's FG% at `dist` feet: the rate of the bucket holding it —
 *  x_lo inclusive, x_hi EXCLUSIVE, since the buckets abut (a shot at
 *  exactly 3 ft is the 3–4 ft bucket's, as the producer floors the
 *  distance) — or null when no bucket does (past the last one, a negative
 *  distance, an empty curve). */
export function leagueRateAt(curve: readonly CurveRow[], dist: number): number | null {
  const row = curve.find((r) => dist >= r.x_lo && dist < r.x_hi);
  return row && Number.isFinite(row.rate) ? row.rate : null;
}

/** A bin's colour: goals above or below the shots' summed xG, per shot, on
 *  the diverging ramp for hockey; for hoops, FG% minus the league's FG% at
 *  the bin's mean distance on the diverging ramp when a `curve` is given,
 *  else FG% on the sequential ramp. With a curve, a bin whose distance no
 *  bucket holds is null (no baseline, no colour): the two ramps never mix
 *  on one chart. */
export function binSlot(b: BinStats, kind: MadeKind, curve: readonly CurveRow[] | null = null): ChartSlot | null {
  if (kind === "goals") return divergingSlot((b.made - b.sumXg) / b.n, XG_CUTS);
  if (!curve) return sequentialSlot(b.made / b.n);
  const league = leagueRateAt(curve, b.sumDist / b.n);
  return league === null ? null : divergingSlot(b.made / b.n - league, LEAGUE_CUTS);
}

export const pct = (x: number) => `${Math.round(100 * x)}%`;
/** Signed to one decimal, the sign taken AFTER rounding so −0.04 reads "+0.0", never "−0.0". */
export const signed = (x: number) => {
  const r = Number(x.toFixed(1));
  return `${r >= 0 ? "+" : "−"}${Math.abs(r).toFixed(1)}`;
};

/** The readout for a bin: "23 shots · 48% FG · 12 ft", or on a rink
 *  "23 shots · 3 goals · +0.9 vs xG · 31 ft" (a smoothed bin's goals are
 *  fractional: "3.1 goals"). */
export function readoutText(b: BinStats, kind: MadeKind): string {
  const shots = `${b.n.toLocaleString("en-US")} ${b.n === 1 ? "shot" : "shots"}`;
  const ft = `${Math.round(b.sumDist / b.n)} ft`;
  if (kind === "FG") return `${shots} · ${pct(b.made / b.n)} FG · ${ft}`;
  const goals = Number.isInteger(b.made) ? b.made : b.made.toFixed(1);
  return `${shots} · ${goals} ${b.made === 1 ? "goal" : "goals"} · ${signed(b.made - b.sumXg)} vs xG · ${ft}`;
}

/** The surface a shot must lie on to be binned: the half court (±25 ft,
 *  the baseline to centre court) or the attacking half of the rink (±42.5
 *  ft, the end boards to centre ice). Anything else — a heave from the
 *  backcourt, an own-zone empty-net shot, a sentinel coordinate — would
 *  bin off the viewBox: drawn unseen, counted as a mark, and the busiest
 *  such bin would shrink every visible square through `squareScale`'s max. The
 *  page drops them before `shotBins` and counts them in its note. */
export function onSurface(s: Shot, kind: "court" | "rink"): boolean {
  return kind === "court"
    ? Math.abs(s.x) <= COURT.width / 2 && s.y >= -COURT.hoop && s.y <= COURT.half - COURT.hoop
    : Math.abs(s.x) <= RINK.width / 2 && s.y >= -RINK.goalLine && s.y <= RINK_GOAL_Y;
}

/** The nearest bin from `from` in direction `[dx, dy]` (unit axis; +y is
 *  down the screen, as the surfaces draw): among the bins ahead within a
 *  90° cone (the component along the direction at least the one across
 *  it), the closest; null when none. Arrow keys walk the marks with it. */
export function nearestBin(bins: readonly ShotBin[], from: ShotBin, [dx, dy]: readonly [number, number]): ShotBin | null {
  let best: ShotBin | null = null;
  let bestD = Infinity;
  for (const b of bins) {
    if (b === from) continue;
    const [ex, ey] = [b.cx - from.cx, b.cy - from.cy];
    const along = ex * dx + ey * dy;
    if (along <= 0 || along < Math.abs(ex * -dy + ey * dx)) continue;
    const d = Math.hypot(ex, ey);
    if (d < bestD) [best, bestD] = [b, d];
  }
  return best;
}

/** A bin's identity across renders: its lattice centre, which a min-n or
 *  player change never moves (an index would). */
export const binKey = (b: ShotBin) => `${b.cx},${b.cy}`;
