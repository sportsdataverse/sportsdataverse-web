type Pair = { code: string; wins: number; losses: number; count: number; scored: number; allowed: number };
type Row = { code: string; net: number; rank: number | null; qualified: Pair[] };
const contribution = (p: Pair) => Math.sign(p.wins - p.losses);

export function matrixInfluence(focus: Row, league: Row[]) {
  const games = focus.qualified.reduce((n, c) => n + c.count, 0);
  const points = focus.qualified.reduce((n, c) => n + c.scored - c.allowed, 0);
  const rows = focus.qualified.map(cell => {
    const remaining = games - cell.count;
    const net = focus.net - contribution(cell);
    // Remove this pairing from both row teams, each under its own venue filter.
    const ahead = league.filter(peer => {
      if (peer.code === focus.code || !peer.qualified.length) return false;
      const reverse = peer.code === cell.code && peer.qualified.find(q => q.code === focus.code);
      if (!reverse) return peer.net > net;
      return peer.qualified.length > 1 && peer.net - contribution(reverse) > net;
    });
    const rank = remaining ? ahead.length + 1 : null;
    const differential = cell.scored - cell.allowed;
    return {
      opponent: cell.code, gamesRemoved: cell.count, contribution: contribution(cell),
      difference: differential, oppositeSigns: contribution(cell) * differential < 0,
      gamesLeft: remaining, marginLeft: remaining ? (points - differential) / remaining : null,
      netLeft: remaining ? net : null, rankLeft: rank, placesGained: rank && focus.rank ? focus.rank - rank : null,
    };
  }).sort((a,b) => Math.abs(b.placesGained ?? 0) - Math.abs(a.placesGained ?? 0) || a.opponent.localeCompare(b.opponent));
  const ranks = rows.flatMap(r => r.rankLeft === null ? [] : [r.rankLeft]);
  return { games, margin: games ? points / games : null, rows,
    best: ranks.length ? Math.min(...ranks) : null, worst: ranks.length ? Math.max(...ranks) : null };
}
