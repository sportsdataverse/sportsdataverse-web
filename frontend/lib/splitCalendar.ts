export const calendarSpans = ["7","14","28","42"];
export const calendarMinimums = ["2","3","5","8"];
type Row = { ref:string; date:string; day:number; value:number | null };
const iso = (day:number) => new Date(day*86_400_000).toISOString().slice(0,10);

// Keep the period boundary hard. A prior window never borrows games from
// across the split. A zero is a measurement, including a back-to-back tie.
export function splitCalendar(rows: Row[], span:number, minimum:number, direction:number) {
  function block(end:number) {
    const start = end-span+1;
    const sample = rows.filter(g=>g.day>=start && g.day<=end);
    const values = sample.flatMap(g=>g.value === null ? [] : [g.value]);
    const total = values.reduce((sum,v)=>sum+v,0);
    return {
      total, start:iso(start), end:iso(end), games:sample.length, observed:values.length, missing:sample.length-values.length,
      mean:values.length>=minimum ? total/values.length : null,
      refs:sample.map(g=>g.ref).join(" "),
    };
  }
  const windows = [...new Set(rows.map(g=>g.day))].sort((a,b)=>a-b).map(day=>{
    const { total, ...current } = block(day), prior = block(day-span);
    // All measures are small integers. Combine their sums before dividing
    // once so equal changes have identical values even for fractional means.
    const change = current.mean === null || prior.mean === null ? null :
      (total * prior.observed - prior.total * current.observed) / (current.observed * prior.observed);
    return {
      ...current, prior_start:prior.start, prior_end:prior.end, prior_games:prior.games,
      prior_observed:prior.observed, prior_missing:prior.missing, prior_mean:prior.mean, prior_refs:prior.refs,
      change, favorable_change:change === null ? null : direction*change,
    };
  });
  const comparisons = windows.filter(w=>w.favorable_change !== null);
  // The earliest endpoint wins a tie.
  const peak = comparisons.reduce<typeof windows[number] | undefined>((best,w)=>
    !best || w.favorable_change! > best.favorable_change! ? w : best, undefined);
  return { windows, peak, compared:comparisons.length, latest:windows.at(-1) };
}
