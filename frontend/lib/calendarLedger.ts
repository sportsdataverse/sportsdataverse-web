type Game = {
  ref: string; date: string; hosting?: string; visiting?: string; host: number; road: number;
  home: string; away: string;
};

export function teamMonth(team: string, games: Game[]) {
  const meetings = new Map<string, number>();
  let wins = 0, losses = 0, ties = 0, balance = 0, scored = 0, conceded = 0;
  const rows = games.filter(g => g.hosting === team || g.visiting === team).map((g, i, list) => {
    const home = g.hosting === team;
    const opponent = home ? g.away : g.home;
    const points = home ? g.host : g.road;
    const allowed = home ? g.road : g.host;
    const margin = points - allowed;
    const meeting = (meetings.get(opponent) ?? 0) + 1;
    meetings.set(opponent, meeting);
    scored += points;
    conceded += allowed;
    balance += margin;
    if (margin > 0) wins++;
    else if (margin < 0) losses++;
    else ties++;
    const daysSince = i ? (Date.parse(g.date) - Date.parse(list[i-1].date)) / 86400000 : null;
    return { ref: g.ref, date: g.date, venue: home ? "Home" : "Away", opponent, meeting, points, allowed,
      margin, result: margin > 0 ? "Win" : margin < 0 ? "Loss" : "Tie", wins, losses, ties, balance, daysSince };
  });
  function split(matches: typeof rows) {
    return { games: matches.length, wins: matches.filter(r => r.margin > 0).length,
      losses: matches.filter(r => r.margin < 0).length, ties: matches.filter(r => r.margin === 0).length,
      net: matches.reduce((sum, r) => sum + r.margin, 0) };
  }
  const segments = [
    { label: "Full sample", ...split(rows) },
    { label: "Home", ...split(rows.filter(r => r.venue === "Home")) },
    { label: "Away", ...split(rows.filter(r => r.venue === "Away")) },
    { label: "Within five", ...split(rows.filter(r => Math.abs(r.margin) <= 5)) },
    { label: "Consecutive dates", ...split(rows.filter(r => r.daysSince === 1)) },
    { label: "Repeat meetings", ...split(rows.filter(r => r.meeting > 1)) },
  ];
  return { rows, segments, scored, conceded, opponents: meetings.size };
}
