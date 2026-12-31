type RecordRow = { code:string; wins:number; ties:number; count:number; rank:number };
const units = (r:RecordRow) => 2*r.wins+r.ties;

// The target is the record at the requested position, even inside a tied block.
// Integer half-wins avoid rounding errors around the line.
export function standingsLine(rows:RecordRow[], position:number) {
  const target = rows[position-1];
  if (!target) return null;
  const points = units(target);
  const entries = rows.map(r => {
    const gap = units(r)*target.count - points*r.count;
    const added = 2*target.count-points;
    const rankAfter = (delta:number) => 1 + rows.filter(t => t.code !== r.code &&
      units(t)*(r.count+1) > (units(r)+delta)*t.count).length;
    return {
      code:r.code, rank:r.rank, games:r.count, wins:r.wins, losses:r.count-r.wins-r.ties, ties:r.ties,
      status:gap > 0 ? "Above" : gap < 0 ? "Below" : "At line",
      gap_pp:100*gap/(2*r.count*target.count),
      wins_needed:gap >= 0 ? 0 : !added ? null : Math.ceil(-gap/added),
      losses_tolerated:gap < 0 || !points ? null : Math.floor(gap/points),
      rank_after_win:rankAfter(2), rank_after_loss:rankAfter(0),
    };
  });
  return { entries, rate:points/(2*target.count), position,
    at:entries.filter(r=>r.status==="At line").length,
    above:entries.filter(r=>r.status==="Above").length };
}
