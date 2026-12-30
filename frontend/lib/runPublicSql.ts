import { initDb } from "./platform/duckdb.ts";
import { assets, fields, limitPreview, previewSql } from "./publicSql.ts";
import type { Row } from "./workspaceQuery.ts";

export async function runPublicSql(sql: string, file: string, comparison?: string) {
  // One extra row distinguishes an exact fit from an incomplete preview.
  const query = previewSql(sql, true);
  const sources = comparison ? {stats: file, comparison} : {stats: file};
  for (const name of Object.values(sources)) {
    if (!assets.some(asset => asset.file === name)) throw new Error("Choose a listed season.");
  }
  const db = await initDb();
  async function execute() {
    const connection = await db.connect();
    for (const [table, name] of Object.entries(sources)) {
      const response = await fetch("/api/public/sql/" + name, { signal: AbortSignal.timeout(15000), credentials: "omit" });
      if (!response.ok) throw new Error("Release unavailable");
      await db.registerFileBuffer(name, new Uint8Array(await response.arrayBuffer()));
      const read = name.endsWith(".csv") ? "read_csv_auto" : "read_parquet";
      await connection.query(`CREATE TEMP TABLE ${table} AS SELECT ${fields} FROM ${read}('${name}')`);
    }
    await connection.query("SET enable_external_access = false");
    await connection.query("SET lock_configuration = true");
    const result = await connection.query(query);
    const rows: Row[] = result.toArray().map(row => Object.fromEntries(
      Object.entries(row.toJSON()).map(([key, value]) =>
        [key, typeof value !== "bigint" ? value : Number.isSafeInteger(Number(value)) ? Number(value) : String(value)])
    ));
    return limitPreview(rows);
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
