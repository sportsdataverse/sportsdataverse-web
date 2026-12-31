type Score = { scored: number; allowed: number };
const result = (g: Score) => g.scored === g.allowed ? "T" : g.scored > g.allowed ? "W" : "L";

// Use the very same runs for both sides of the comparison. For example, a
// three-game run contributes neither endpoint to the Game 4 comparison.
export function tripPairs<T extends Score>(runs: { games: T[] }[], position: string) {
  const pairs = runs.flatMap(({ games }) => {
    const index = position === "Last observed" ? games.length - 1 : Number(position) - 1;
    const start = games[0], later = games[index];
    if (index < 1 || !later) return [];
    const scoring = later.scored - start.scored;
    const allowed = later.allowed - start.allowed;
    return [{ start, later, position: index + 1, scoring, allowed, swing: scoring - allowed,
      transition: result(start) + " to " + result(later) }];
  });
  const mean = (key: "scoring" | "allowed" | "swing") =>
    pairs.length ? pairs.reduce((sum, p) => sum + p[key], 0) / pairs.length : null;
  return {
    pairs, excluded: runs.length - pairs.length,
    scoring: mean("scoring"), allowed: mean("allowed"), swing: mean("swing"),
    improved: pairs.filter(p => p.swing > 0).length,
    unchanged: pairs.filter(p => !p.swing).length,
    declined: pairs.filter(p => p.swing < 0).length,
    rebounds: pairs.filter(p => p.transition === "L to W").length,
    reversals: pairs.filter(p => p.transition === "W to L").length,
  };
}
