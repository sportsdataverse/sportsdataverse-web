type Score = { scored: number; allowed: number };
const result = (n: number) => n > 0 ? "Win" : n < 0 ? "Loss" : "Tie";

// Shift the signed differential, never individual scores. Keep the original
// sample fixed, even for games that cross a margin-band boundary.
export function shiftMargins<T extends Score>(games: T[], shift: number, min: number, max: number | null) {
  const rows = games.map(game => {
    const before = game.scored - game.allowed, after = before + shift;
    const actual = result(before), adjusted = result(after);
    const leaves = Math.abs(after) < min || (max !== null && Math.abs(after) > max);
    return { game, before, after, actual, adjusted, leaves, changed: actual !== adjusted };
  });
  const wins = rows.filter(r => r.after > 0).length, losses = rows.filter(r => r.after < 0).length;
  const count = rows.length, ties = count - wins - losses;
  const changed = rows.filter(r => r.changed);
  const flips = changed.filter(r => r.actual !== "Tie" && r.adjusted !== "Tie").length;
  const gained = rows.reduce((sum, r) => sum + Math.sign(r.after) - Math.sign(r.before), 0) / 2;
  return { rows, wins, losses, ties, count, changed, flips, gained,
    crossings: rows.filter(r => r.leaves).length, rate: count ? (wins + ties / 2) / count : null };
}
