export type Dimension = { delimiter:string; prefix:boolean; name:string; original:boolean };

export function measureParts(label:string, split?:Dimension) {
  if (!split) return [label];
  const {delimiter,prefix} = split;
  const i = prefix ? label.indexOf(delimiter) : label.lastIndexOf(delimiter);
  if (!delimiter || i < 1) return [];
  const first = label.slice(0,i), last = label.slice(i + delimiter.length);
  if (!first.trim() || !last.trim()) return [];
  return [prefix ? last : first, prefix ? first : last, ...(split.original ? [label] : [])];
}

export function measureCoverage(labels:string[][]) {
  const valid = labels.filter(row => row.length);
  const metrics = [...new Set(valid.map(row => row[0]))];
  const levels = [...new Set(valid.map(row => row[1]))];
  const present = new Set(valid.map(([metric,level]) => JSON.stringify([metric,level])));
  const missing = metrics.flatMap(metric => levels.filter(level =>
    !present.has(JSON.stringify([metric,level]))).map(level => ({ metric,level })));
  return { metrics, levels, missing };
}
