import { datasets } from "./publicData.ts";

type Measurements = Record<string, { rows: number; populated: Record<string, number> }>;
type Status = "Unknown" | "Complete" | "Partial" | "Missing";

export function coverageCell(count?: number, total?: number) {
  if (count == null || !Number.isSafeInteger(count) || count < 0 ||
      total == null || !Number.isSafeInteger(total) || total <= 0 || count > total) {
    return { status: "Unknown" as const, percent: null, detail: "No verified measurement." };
  }
  const status: Status = !count ? "Missing" : count === total ? "Complete" : "Partial";
  const value = count / total * 100;
  const percent = value > 99.9 && count < total ? ">99.9%" :
    value > 0 && value < 0.1 ? "<0.1%" : Number(value.toFixed(1)) + "%";
  return { status, percent, detail: count.toLocaleString("en-US") + " of " +
    total.toLocaleString("en-US") + " rows populated." };
}

// Walk approved public projections only. Unrecognized releases and fields never become UI options.
export function availability(measures: Measurements) {
  const years = [...new Set(datasets.flatMap(d => d.releases.map(r => r.year)))].sort((a,b) => b-a);
  return datasets.flatMap(d => d.fields.map(field => ({
    field, title: d.title, slug: d.slug, league: d.league,
    cells: years.map(year => {
      const release = d.releases.find(r => r.year === year);
      const measured = release && measures[release.sha256];
      const count = measured && measured.rows === release?.rowCount ? measured.populated?.[field] : undefined;
      const cell = coverageCell(count, release?.rowCount);
      const populated = cell.status === "Unknown" ? null : count ?? null;
      return {
        year, ...cell,
        detail: release ? cell.detail : "No public release for this season.",
        total: release?.rowCount ?? null,
        populated,
        missing: release && populated !== null ? release.rowCount - populated : null,
      };
    }),
  })));
}
export type FieldCoverage = ReturnType<typeof availability>[number];
