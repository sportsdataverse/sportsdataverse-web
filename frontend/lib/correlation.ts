export function correlation(x: number[], y: number[]): number | null {
  if (x.length < 2 || x.length !== y.length) return null;
  const mean = (values: number[]) => values.reduce((sum, n) => sum + n, 0) / values.length;
  const mx = mean(x), my = mean(y);
  let xx = 0, yy = 0, xy = 0;
  for (let i = 0; i < x.length; i++) {
    const dx = x[i] - mx, dy = y[i] - my;
    xx += dx * dx;
    yy += dy * dy;
    xy += dx * dy;
  }
  if (!xx || !yy || x.every(v => v === x[0]) || y.every(v => v === y[0])) return null;
  const r = xy / Math.sqrt(xx * yy);
  return Number.isFinite(r) ? Math.max(-1, Math.min(1, r)) : null;
}
