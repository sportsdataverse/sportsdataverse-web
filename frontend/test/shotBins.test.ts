import { test } from 'node:test';
import assert from 'node:assert/strict';
import { binKey, binSlot, shotBins, SHOT_GRID, squareScale, leagueRateAt, nearestBin, onSurface, readoutText, type CurveRow, type ShotBin } from '../lib/platform/viz/shotBins.ts';
import { COURT, RINK, RINK_GOAL_Y, type Shot } from '../lib/platform/viz/surfaces.ts';

const shot = (x: number, y: number, made = false, xg?: number): Shot => ({ x, y, made, dist: Math.hypot(x, y), ...(xg === undefined ? {} : { xg }) });

test('shotBins puts (0,0), (0.5,0.2) and (10,10) on the court into 2 bins, counts 2 and 1', () => {
  const bins = shotBins([shot(0, 0, true), shot(0.5, 0.2), shot(10, 10, true, 0.3)], 'court');
  assert.equal(bins.length, 2);
  assert.deepEqual(bins.map((b) => b.n), [2, 1]);
  assert.deepEqual(bins[0], { cx: 0, cy: -1, n: 2, made: 1, sumDist: Math.hypot(0.5, 0.2), sumXg: 0 });
  assert.equal(bins[1].made, 1);
  assert.ok(Math.abs(bins[1].sumXg - 0.3) < 1e-12 && Math.abs(bins[1].sumDist - Math.hypot(10, 10)) < 1e-12);
  assert.deepEqual([bins[1].cx, bins[1].cy], [9, 11]);
  assert.deepEqual(shotBins([], 'court'), []);
});

/** A deterministic uniform fill (an LCG), so the count is the same every run. */
function uniform(n: number, x0: number, x1: number, y0: number, y1: number): Shot[] {
  let seed = 1;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: n }, () => shot(x0 + (x1 - x0) * rnd(), y0 + (y1 - y0) * rnd()));
}
/** Every 0.05 ft of the surface: every cell it can touch, boundary partials included. */
function grid(x0: number, x1: number, y0: number, y1: number): Shot[] {
  const out: Shot[] = [];
  for (let x = x0; x <= x1; x += 0.05) for (let y = y0; y <= y1; y += 0.05) out.push(shot(x, y));
  return out;
}

test('50,000 uniform points over a half court make at most 300 bins on the square grid; the rink too', () => {
  const w2 = COURT.width / 2;
  const court = uniform(50_000, -w2, w2, -COURT.hoop, COURT.half - COURT.hoop);
  const n = shotBins(court, "court").length;
  assert.ok(n <= 300 && n >= 250, `court: ${n} bins`);
  const r2 = RINK.width / 2;
  const rink = uniform(50_000, -r2, r2, -RINK.goalLine, RINK_GOAL_Y);
  const m = shotBins(rink, "rink").length;
  assert.ok(m <= 300 && m >= 250, `rink: ${m} bins`);
  // and exhaustively: every cell either surface can touch
  assert.ok(shotBins(grid(-w2, w2, -COURT.hoop, COURT.half - COURT.hoop), "court").length <= 300);
  assert.ok(shotBins(grid(-r2, r2, -RINK.goalLine, RINK_GOAL_Y), "rink").length <= 300);
});

test('cell edges belong to the higher coordinate and outer centres stay visible', () => {
  for (const kind of ['court', 'rink'] as const) {
    const { side, originY } = SHOT_GRID[kind];
    const bins = shotBins([shot(-side/2, originY - side/2), shot(0, originY),
      shot(side/2, originY + side/2), shot(-side/2 - 0.001, originY)], kind);
    assert.deepEqual(bins.map(b => [b.cx, b.cy, b.n]), [[0,originY,2],[side,originY + side,1],[-side,originY,1]]);
    const x = (kind === 'court' ? COURT : RINK).width / 2;
    const ys = kind === 'court' ? [-COURT.hoop, COURT.half - COURT.hoop] : [-RINK.goalLine, RINK_GOAL_Y];
    const corners = shotBins(ys.flatMap(y => [shot(-x,y),shot(x,y)]), kind);
    assert.equal(corners.length, 4);
    for (const {cx,cy} of corners) assert.ok(onSurface(shot(cx,cy),kind));
  }
});

test('one shot is a small square, more shots scale from 30% to 100% of cell width', () => {
  assert.equal(squareScale(1, 40), 0.18);
  assert.equal(squareScale(1, 1), 0.18);
  assert.ok(Math.abs(squareScale(2, 40) - (0.3 + 0.7 * Math.sqrt(1 / 39))) < 1e-12);
  assert.ok(Math.abs(squareScale(2, 1e9) - 0.3) < 1e-4, 'the floor is 30% of the side');
  assert.equal(squareScale(40, 40), 1);
  assert.ok(Math.abs(squareScale(11, 41) - (0.3 + 0.7 * 0.5)) < 1e-12);
  assert.equal(squareScale(2, 2), 1);
});

test('binSlot: FG% on the sequential ramp; goals − xG per shot on the diverging ramp; readout text', () => {
  const hoops: ShotBin = { cx: 0, cy: 0, n: 23, made: 11, sumDist: 23 * 12.4, sumXg: 0 };
  assert.equal(binSlot(hoops, 'FG'), 'seq-3');
  assert.equal(binSlot({ ...hoops, made: 23 }, 'FG'), 'seq-5');
  assert.equal(binSlot({ ...hoops, made: 0 }, 'FG'), 'seq-1');
  assert.equal(readoutText(hoops, 'FG'), '23 shots · 48% FG · 12 ft');
  const rink: ShotBin = { cx: 0, cy: 0, n: 23, made: 3, sumDist: 23 * 31, sumXg: 2.1 };
  assert.equal(binSlot(rink, 'goals'), 'div-pos-1'); // +0.9 / 23 = 0.039
  assert.equal(binSlot({ ...rink, made: 0 }, 'goals'), 'div-neg-2'); // −2.1 / 23 = −0.091
  assert.equal(binSlot({ ...rink, sumXg: 3 }, 'goals'), 'div-mid');
  assert.equal(readoutText(rink, 'goals'), '23 shots · 3 goals · +0.9 vs xG · 31 ft');
  assert.equal(readoutText({ n: 1, made: 1, sumDist: 5, sumXg: 0.4 }, 'goals'), '1 shot · 1 goal · +0.6 vs xG · 5 ft');
  assert.equal(readoutText({ n: 2, made: 0, sumDist: 54, sumXg: 0.04 }, 'goals'), '2 shots · 0 goals · +0.0 vs xG · 27 ft', 'no −0.0');
  assert.equal(readoutText({ n: 2, made: 0, sumDist: 54, sumXg: 0.06 }, 'goals'), '2 shots · 0 goals · −0.1 vs xG · 27 ft');
});

test('onSurface: a point at (0, 60) is off the court; the baseline strip, the corners and the rink halves are pinned', () => {
  assert.equal(onSurface(shot(0, 60), 'court'), false, 'a backcourt heave');
  assert.equal(onSurface(shot(0, 41.75), 'court'), true, 'the centre line');
  assert.equal(onSurface(shot(0, 41.8), 'court'), false);
  assert.equal(onSurface(shot(-25, -5.25), 'court'), true, 'the baseline corner');
  assert.equal(onSurface(shot(25.1, 10), 'court'), false, 'past the sideline');
  assert.equal(onSurface(shot(0, -5.3), 'court'), false, 'behind the baseline');
  assert.equal(onSurface(shot(0, 100), 'rink'), false, 'past centre ice: the drawn half ends at 89');
  assert.equal(onSurface(shot(42.5, 89), 'rink'), true);
  assert.equal(onSurface(shot(0, -11), 'rink'), true, 'the end boards');
  assert.equal(onSurface(shot(0, -11.1), 'rink'), false);
  assert.equal(onSurface(shot(42.6, 10), 'rink'), false);
  // and through the page's path: the heave never reaches a bin
  const kept = [shot(0, 0), shot(0.5, 0.2), shot(0, 60)].filter((s) => onSurface(s, 'court'));
  assert.equal(shotBins(kept, "court").length, 1);
});

test('nearestBin walks to the closest bin inside a 90° cone in that direction; binKey is the lattice centre', () => {
  const at = (cx: number, cy: number): ShotBin => ({ cx, cy, n: 1, made: 0, sumDist: 0, sumXg: 0 });
  const o = at(0, 0);
  const bins = [o, at(3, 0), at(6, 0), at(0, 3), at(-3, 0), at(2, 2.5), at(-1, -8)];
  assert.equal(nearestBin(bins, o, [1, 0]), bins[1], 'right');
  assert.equal(nearestBin(bins, o, [0, 1]), bins[3], 'down (+y is down the screen)');
  assert.equal(nearestBin(bins, o, [-1, 0]), bins[4], 'left');
  assert.equal(nearestBin(bins, o, [0, -1]), bins[6], 'up: (-1, -8) is inside the cone');
  assert.equal(nearestBin([o, at(5, 5.1)], o, [1, 0]), null, 'outside the cone (more across than along)');
  assert.equal(nearestBin([o], o, [1, 0]), null);
  assert.equal(binKey(at(1.5, -2)), '1.5,-2');
});

test('leagueRateAt: the bucket holding the distance, x_lo inclusive and x_hi exclusive; past the curve → null', () => {
  const curve: CurveRow[] = [{ x_lo: 0, x_hi: 3, rate: 0.62 }, { x_lo: 3, x_hi: 10, rate: 0.41 }];
  assert.equal(leagueRateAt(curve, 4.2), 0.41);
  assert.equal(leagueRateAt(curve, 0), 0.62, 'the first bucket starts at 0');
  assert.equal(leagueRateAt(curve, 2.999), 0.62);
  assert.equal(leagueRateAt(curve, 3), 0.41, 'a distance exactly at a boundary is the UPPER bucket\'s (x_hi exclusive)');
  assert.equal(leagueRateAt(curve, 10), null, 'the last x_hi is past the curve');
  assert.equal(leagueRateAt(curve, 10.5), null);
  assert.equal(leagueRateAt(curve, -0.1), null);
  assert.equal(leagueRateAt([], 4.2), null);
  assert.equal(leagueRateAt([{ x_lo: 0, x_hi: 3, rate: NaN }], 1), null, 'a bucket without a rate is no baseline');
  // unsorted rows find the same bucket
  assert.equal(leagueRateAt([curve[1], curve[0]], 1), 0.62);
});

test('binSlot vs the league: FG% − leagueRateAt(mean distance) on the diverging ramp at ±3/6/9 pp; null curve → sequential — a distance with no curve rate gives a null slot (null stays null)', () => {
  const curve: CurveRow[] = [{ x_lo: 0, x_hi: 3, rate: 0.62 }, { x_lo: 3, x_hi: 10, rate: 0.41 }];
  // a bin at 0.50 made / 4.2 ft against the league's 0.41 there: +9 pp, the third step (the 0.09 cut is inclusive)
  const at = (made: number, n: number, ft: number): ShotBin => ({ cx: 0, cy: 0, n, made, sumDist: n * ft, sumXg: 0 });
  assert.equal(binSlot(at(50, 100, 4.2), 'FG', curve), 'div-pos-3');
  assert.equal(binSlot(at(49, 100, 4.2), 'FG', curve), 'div-pos-2', '+8 pp');
  assert.equal(binSlot(at(47, 100, 4.2), 'FG', curve), 'div-pos-2', '+6 pp');
  assert.equal(binSlot(at(44, 100, 4.2), 'FG', curve), 'div-pos-1', '+3 pp');
  assert.equal(binSlot(at(43, 100, 4.2), 'FG', curve), 'div-mid', '+2 pp');
  assert.equal(binSlot(at(37, 100, 4.2), 'FG', curve), 'div-neg-1', '−4 pp (0.38 − 0.41 is −0.02999… in floating point: the exact cut is not a stable test value)');
  assert.equal(binSlot(at(31, 100, 4.2), 'FG', curve), 'div-neg-3', '−10 pp');
  assert.equal(binSlot(at(62, 100, 1), 'FG', curve), 'div-mid', 'exactly the league rate');
  // the bin's distance is its MEAN: 100 shots summing to 420 ft read the 3–10 ft bucket, not the 0–3
  assert.equal(binSlot({ n: 100, made: 62, sumDist: 420, sumXg: 0 }, 'FG', curve), 'div-pos-3');
  // null curve: the plain FG% ramp (what the page draws without a baseline)
  assert.equal(binSlot(at(50, 100, 4.2), 'FG', null), 'seq-3');
  assert.equal(binSlot(at(50, 100, 4.2), 'FG'), 'seq-3');
  // a curve that does not reach the bin's distance: no colour, never the other ramp
  assert.equal(binSlot(at(50, 100, 12), 'FG', curve), null);
  // hockey ignores the curve
  assert.equal(binSlot({ n: 23, made: 3, sumDist: 23 * 31, sumXg: 2.1 }, 'goals', curve), 'div-pos-1');
});
