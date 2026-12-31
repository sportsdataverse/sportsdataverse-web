type Candidate = {
  file: string; previous: string; current: string; studies: string[]; quietHours: number;
  checks: { kind: string; match: boolean; reason: string }[];
};
export type Receipt = { window: string; end: number; keys: string[] };

export function releaseDigest(start: string, end: string, candidates: Candidate[], history: Receipt[]) {
  const window = start + "/" + end;
  const at = Date.parse(end);
  const duplicate = history.some(r => r.window === window);
  const last = new Map<string, number>();
  for (const receipt of history) for (const key of receipt.keys) {
    last.set(key, Math.max(last.get(key) ?? -Infinity, receipt.end));
  }

  // The watch list has one target per dataset and season. Group all matched
  // changes on that file into one item while auditing each decision.
  const files = candidates.map(c => {
    const checks = c.checks.map(check => {
      const key = c.file + "/" + check.kind;
      const previous = last.get(key);
      const quiet = previous !== undefined && at - previous < c.quietHours * 3600000;
      const hold = !check.match ? "" : duplicate ? "Window already receipted." :
        previous !== undefined && at <= previous ? "Already covered by a later or equal snapshot." :
        quiet ? "Inside the " + c.quietHours + "-hour quiet interval." : "";
      return { ...check, key, included: check.match && !hold, reason: hold || check.reason };
    });
    return { ...c, checks, included: checks.filter(check => check.included) };
  });
  const items = files.filter(f => f.included.length)
    .sort((a, b) => Number(!!b.studies.length) - Number(!!a.studies.length) || a.file.localeCompare(b.file));
  const empty = duplicate ? "A test receipt already covers this window." :
    "No eligible changes. Check the threshold, quiet interval, pause settings and source access below.";
  return { files, items, start, end, window, empty };
}

export function testReceipt(digest: ReturnType<typeof releaseDigest>, consent: boolean, verified: boolean, history: Receipt[]) {
  if (!consent || !verified || !digest.items.length || history.some(r => r.window === digest.window)) return null;
  return {
    window: digest.window, end: Date.parse(digest.end),
    keys: digest.items.flatMap(item => item.included.map(check => check.key)),
  };
}
