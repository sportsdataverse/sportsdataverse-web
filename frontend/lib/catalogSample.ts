import type { Dataset, Release } from "./catalogView.ts";
import { license } from "./publicData.ts";

function valid(value: unknown, type: string) {
  switch (type) {
    case "Integer": return Number.isSafeInteger(value);
    case "Number": return Number.isFinite(value);
    case "Text": return typeof value === "string";
    case "Date": return typeof value === "string" && /^\d{4}-\d\d-\d\d$/.test(value) &&
      Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
    default: return false;
  }
}

export function sampleComparison(dataset: Dataset, before: Release, after: Release) {
  return dataset.definitions.map(({ Field: field, Type: type }) => {
    function check(release: Release) {
      const cells = release.sample.map(row => row[field])
        .filter(v => v != null && !(typeof v === "string" && !v.trim()));
      const invalid = cells.filter(v => !valid(v, type)).length;
      return { values: new Set(cells), count: cells.length, invalid, rows: release.sample.length };
    }
    const a = check(before), b = check(after);
    const shared = [...a.values].filter(v => b.values.has(v)).length;
    return {
      dataset: dataset.slug, scope: "Public samples", before: before.year, after: after.year, field, type,
      key_field: dataset.keys.includes(field),
      review: [a, b].some(r => !r.rows || r.invalid > 0 || r.count < r.rows),
      before_rows: a.rows, after_rows: b.rows, before_count: a.count, after_count: b.count,
      before_invalid: a.invalid, after_invalid: b.invalid,
      before_distinct: a.values.size, after_distinct: b.values.size, shared,
      before_only: a.values.size - shared, after_only: b.values.size - shared,
      before_source: before.url, before_sha256: before.sha256, after_source: after.url, after_sha256: after.sha256,
      attribution: "ESPN via SportsDataverse", license,
    };
  });
}
