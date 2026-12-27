import { initDb } from "./platform/duckdb.ts";
import { assets, fields, previewSql } from "./publicSql.ts";
import type { Row } from "./workspaceQuery.ts";

export async function runPublicSql(sql: string, file: string): Promise<Row[]> {
  const query = previewSql(sql);
  if (!assets.some(asset => asset.file === file)) throw new Error("Choose a listed season.");
  const db = await initDb();
  async function execute() {
    const connection = await db.connect();
    const response = await fetch("/api/public/sql/" + file, { signal: AbortSignal.timeout(15000), credentials: "omit" });
    if (!response.ok) throw new Error("Release unavailable");
    await db.registerFileBuffer(file, new Uint8Array(await response.arrayBuffer()));
    const read = file.endsWith(".csv") ? "read_csv_auto" : "read_parquet";
    await connection.query("CREATE TEMP TABLE stats AS SELECT " + fields + " FROM " + read + "('" + file + "')");
    await connection.query("SET enable_external_access = false");
    await connection.query("SET lock_configuration = true");
    const result = await connection.query(query);
    return result.toArray().map(row => Object.fromEntries(
      Object.entries(row.toJSON()).map(([key, value]) =>
        [key, typeof value !== "bigint" ? value : Number.isSafeInteger(Number(value)) ? Number(value) : String(value)])
    ));
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("Query timed out")), 30000);
    });
    return await Promise.race([execute(), timeout]);
  } finally {
    clearTimeout(timer);
    await db.terminate();
  }
}
