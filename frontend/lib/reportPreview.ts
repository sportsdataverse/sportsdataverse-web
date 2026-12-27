import { sample, type Schedule } from "./reportSchedule.ts";
import { csv } from "./workspaceQuery.ts";

// Both writers consume the identical local snapshot. Neither a query string
// nor an email address reaches DuckDB, a delivery service or this file.
export async function reportPreview(format: Schedule["format"], limit: number) {
  const rows = sample.slice(0, limit);
  if (!rows.length) throw new Error("Empty preview");
  if (format === "csv") return new Blob([csv(rows)], { type: "text/csv" });
  const { initDb } = await import("./platform/duckdb.ts");
  const db = await initDb();
  try {
    const conn = await db.connect();
    await db.registerFileText("sample.csv", csv(rows));
    await conn.query("COPY (SELECT * FROM read_csv_auto('sample.csv', header=true)) TO 'preview.parquet' (FORMAT PARQUET)");
    const data = await db.copyFileToBuffer("preview.parquet");
    return new Blob([new Uint8Array(data)], { type: "application/vnd.apache.parquet" });
  } finally {
    await db.terminate();
  }
}
