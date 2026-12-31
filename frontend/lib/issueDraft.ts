import { datasets } from "./publicData.ts";

export type IssueDraft = {
  version: 1;
  source: "release" | "field" | "game" | "local";
  season: number;
  fields: string[];
  kind: "value" | "coverage" | "ordering";
  expected: string;
  observed: string;
  filters: string[];
  sha256: string | null;
  url: string | null;
};

function invalid(): never {
  throw new Error("Use a version 1 issue with supported fields and a separate expected and observed result.");
}

function clean(value: unknown): value is string {
  if (typeof value !== "string" || !value.trim() || value.length > 500) return false;
  const sensitive = /(?:authorization|bearer\s+|api[._ -]?key|access[._ -]?token|password\s*[=:]|(?:sk|rk)_(?:test|live)_|gh[pousr]_|github_pat_|sdv[-_][a-z\d_-]{8,})/i;
  if (sensitive.test(value) || /[a-z\d_-]{32,}/i.test(value)) {
    throw new Error("Remove credentials, tokens or authorization headers before saving.");
  }
  return !/[\p{Cc}\p{Cf}]/u.test(value);
}

// Never evaluate or fetch a URL supplied by a report. A changed hash must
// still be importable so the reviewer can compare it with the local file.
export function parseIssue(text: string): IssueDraft {
  if (text.length > 16384) invalid();
  let data;
  try { data = JSON.parse(text); } catch { invalid(); }
  if (data?.version !== 1 || Object.keys(data).length !== 10) invalid();
  const { version, source, season, fields, kind, expected, observed, filters, sha256, url } = data;
  if (!["release", "field", "game", "local"].includes(source) || !Number.isInteger(season) ||
      season < 1900 || season > 2200 || !["value", "coverage", "ordering"].includes(kind) ||
      !Array.isArray(fields) || !Array.isArray(filters) || !clean(expected) || !clean(observed)) invalid();
  if (source === "local") {
    if (sha256 !== null || url !== null || fields.length || filters.length ||
        expected !== "[private]" || observed !== "[private]") invalid();
  } else {
    const dataset = datasets.find(d => d.releases.some(r => r.year === season && r.url === url));
    if (!dataset || typeof sha256 !== "string" || !/^[a-f0-9]{64}$/.test(sha256) ||
        !fields.length || new Set(fields).size !== fields.length || fields.some(f => !dataset.fields.includes(f)) ||
        filters.length > 10 || filters.some(f => !clean(f) || !/^[a-z][a-z_0-9]*=.+$/.test(f))) invalid();
    if (source === "game" && dataset.slug !== "nba-schedule") invalid();
  }
  return { version, source, season, fields, kind, expected, observed, filters, sha256, url };
}

export function issueText(file: { year: number; url: string; sha256: string }, source: IssueDraft["source"], form: FormData) {
  const common = { version: 1, source, season: file.year, kind: form.get("kind") };
  const payload = source === "local"
    ? { ...common, fields: [], filters: [], expected: "[private]", observed: "[private]", url: null, sha256: null }
    : {
        ...common, fields: form.getAll("field"), expected: form.get("expected"), observed: form.get("observed"),
        filters: String(form.get("filters") ?? "").split(/\r?\n/).map(f => f.trim()).filter(Boolean),
        url: file.url, sha256: file.sha256,
      };
  return JSON.stringify(parseIssue(JSON.stringify(payload)), null, 2);
}
