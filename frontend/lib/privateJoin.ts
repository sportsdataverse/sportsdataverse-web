import type { Row } from "./workspaceQuery.ts";
export const fileLimit = 2 * 1024 * 1024;
export function checkUpload(file: { name: string; size: number }) {
  const ext = file.name.split(".").pop()?.toLowerCase();
  if (
    !file.size ||
    file.size > fileLimit ||
    (ext !== "csv" && ext !== "parquet")
  )
    throw Error("Choose CSV or Parquet up to 2 MiB.");
  return ext;
}
function key(v: unknown) {
  if (typeof v === "number" && Number.isSafeInteger(v)) return String(v);
  return typeof v === "string" ? v.trim() : "";
}
export function joinPrivate(
  source: Row[],
  upload: Row[],
  column: string,
  foreign: string,
  alias: string,
) {
  if (
    !column ||
    !foreign ||
    !upload.length ||
    upload.length > 2000 ||
    source.length > 250
  )
    throw Error("Choose both keys and up to 2,000 private rows.");
  const index = new Map<string, Set<number>>();
  for (const [i, row] of source.entries()) {
    for (const k of [column, alias]) {
      const id = k && Object.hasOwn(row, k) ? key(row[k]) : "";
      if (!id) continue;
      if (!index.has(id)) index.set(id, new Set());
      index.get(id)!.add(i);
    }
  }
  const rejected: Row[] = [],
    matches: Row[] = [];
  for (const [i, row] of upload.entries()) {
    const id = Object.hasOwn(row, foreign) ? key(row[foreign]) : "";
    const hit = index.get(id);
    if (!hit || hit.size !== 1) {
      rejected.push({
        row: i + 1,
        reason: !id ? "Missing key" : hit ? "Ambiguous" : "Unmatched",
      });
      continue;
    }
    matches.push({
      ...source[[...hit][0]],
      ...Object.fromEntries(
        Object.entries(row).map(([k, v]) => ["private." + k, v]),
      ),
    });
  }
  return { matches, rejected };
}
export function normalizeUpload(rows: Row[]) {
  if (!rows.length || rows.length > 2000 || Object.keys(rows[0]).length > 40)
    throw Error("Use 1–2,000 rows with up to 40 fields.");
  let size = 0;
  return rows.map((row) =>
    Object.fromEntries(
      Object.entries(row).map(([k, v]) => {
        if (
          !k ||
          k.length > 80 ||
          (!["string", "number", "boolean", "bigint"].includes(typeof v) &&
            v != null)
        )
          throw Error("Use simple named fields.");
        size += k.length + String(v).length;
        if (size > 2_000_000)
          throw Error("Expanded data exceeds the local limit.");
        return [k, typeof v === "bigint" ? String(v) : v];
      }),
    ),
  );
}
