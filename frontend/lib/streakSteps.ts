type Span = { id:string; games:{ margin:number }[]; breaker?:unknown };

// The last appearance of an unbroken run has no observed follow-up.
// A single run can contribute to several milestones, once per length.
export function streakSteps<T extends Span>(rows:T[], minimum:number) {
  const longest=rows.reduce((n,r)=>Math.max(n,r.games.length),0);
  const steps=[];
  for (let length=minimum;length<=longest;length++) {
    const reached=rows.filter(r=>r.games.length>=length);
    const observed=reached.filter(r=>r.games.length>length || r.breaker);
    const continued=observed.filter(r=>r.games.length>length);
    const broken=observed.filter(r=>r.games.length===length);
    const close=(r:T)=>Math.abs(r.games[length-1].margin)<=5;
    const tight=observed.filter(close).length;
    const extended=continued.filter(close).length;
    steps.push({
      length, reached:reached.length, observed:observed.length, unknown:reached.length-observed.length,
      continued:continued.length, broken:broken.length,
      rate:observed.length ? continued.length/observed.length : null,
      close_observed:tight, close_continued:extended,
      other_observed:observed.length-tight, other_continued:continued.length-extended,
      example:continued[0]?.id ?? null, ending:broken[0]?.id ?? null,
    });
  }
  return steps;
}
