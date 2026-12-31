type Value = { code: string; value: number };
type Season = { year: number; rows: Value[]; league: Value[]; median: number };

function standings(values: Value[], code: string, ascending: boolean) {
  const team = values.find(v => v.code === code);
  if (!team) return null;
  const better = values.filter(v => ascending ? v.value < team.value : v.value > team.value);
  return {
    value: team.value,
    members: values.map(v => v.code),
    ahead: better.map(v => v.code),
    ties: values.filter(v => v.code !== code && v.value === team.value).map(v => v.code),
    average: values.reduce((sum, v) => sum + v.value, 0) / values.length,
  };
}

const minus = (a: string[], b: string[]) => a.filter(code => !b.includes(code));

// Competition ranks count only strictly better peers. A move into a tie
// counts as a gain only if that opponent was previously ahead.
function reconcile(start: Value[], end: Value[], code: string, ascending: boolean) {
  const a = standings(start, code, ascending);
  const b = standings(end, code, ascending);
  if (!a || !b) return null;
  const passed = minus(a.ahead, b.ahead);
  const lost = minus(b.ahead, a.ahead);
  const raw = b.value - a.value;
  return {
    gain: a.ahead.length - b.ahead.length,
    entries: minus(lost, a.members),
    exits: minus(passed, b.members),
    passed: passed.filter(c => b.members.includes(c)),
    lost: lost.filter(c => a.members.includes(c)),
    tied: minus(b.ties, a.ties),
    untied: minus(a.ties, b.ties),
    raw,
    adjusted: raw - (b.average - a.average),
  };
}

export function peerMovement(series: Season[], code: string, ascending: boolean) {
  return series.slice(1).map((end, index) => {
    const start = series[index];
    const league = reconcile(start.league, end.league, code, ascending);
    const fixed = reconcile(start.rows, end.rows, code, ascending);
    const before = start.rows.find(v => v.code === code);
    const after = end.rows.find(v => v.code === code);
    const crossing = before && after ?
      (before.value < start.median && after.value > end.median ? "Moved above" :
       before.value > start.median && after.value < end.median ? "Moved below" :
       before.value === start.median || after.value === end.median ? "Touched" : "Same side of")
      : null;
    return {
      start: start.year, end: end.year, league, fixed, crossing,
      erased: !!(league && fixed && league.gain > 0 && fixed.gain <= 0),
    };
  });
}
