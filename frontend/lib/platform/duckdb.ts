/**
 * Client-only DuckDB-WASM engine for the /platform/explore exporter.
 *
 * Queries run entirely in the browser against GitHub release assets
 * (parquet/csv) over HTTP range reads — no server, no egress through Vercel.
 * The wasm bundle + worker load lazily from jsDelivr on first use, so the
 * page bundle stays light and Next never has to webpack the wasm.
 *
 * Never import this from server code.
 */

import * as duckdb from "@duckdb/duckdb-wasm";

let dbPromise: Promise<duckdb.AsyncDuckDB> | null = null;

export async function initDb(): Promise<duckdb.AsyncDuckDB> {
  const bundles = duckdb.getJsDelivrBundles();
  const bundle = await duckdb.selectBundle(bundles);
  // Same-origin worker shim around the CDN-hosted worker script.
  const workerUrl = URL.createObjectURL(
    new Blob([`importScripts("${bundle.mainWorker}");`], { type: "text/javascript" })
  );
  const worker = new Worker(workerUrl);
  const db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), worker);
  try {
    await db.instantiate(bundle.mainModule, bundle.pthreadWorker);
    return db;
  } catch (error) {
    worker.terminate();
    throw error;
  } finally {
    URL.revokeObjectURL(workerUrl);
  }
}

export function getDb(): Promise<duckdb.AsyncDuckDB> {
  if (!dbPromise) dbPromise = initDb();
  return dbPromise;
}

export type QueryResult = {
  columns: string[];
  /** Row-major values, stringified for display; null stays null. */
  rows: (string | null)[][];
  rowCount: number;
};

/** SELECT-source SQL for a set of release-asset URLs (parquet or csv). */
export function sourceFor(urls: string[]): string {
  const list = urls.map((u) => `'${u.replace(/'/g, "''")}'`).join(", ");
  const isCsv = urls.every((u) => /\.csv(\.gz)?$/i.test(u));
  return isCsv
    ? `read_csv_auto([${list}], union_by_name=true)`
    : `read_parquet([${list}], union_by_name=true)`;
}

function cellToString(value: unknown): string | null {
  if (value == null) return null;
  if (typeof value === "bigint") return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

type ResultTable = Awaited<ReturnType<duckdb.AsyncDuckDBConnection["query"]>>;

function preview(table: ResultTable, maxRows: number): QueryResult {
  const columns = table.schema.fields.map(field => field.name);
  const rows: QueryResult["rows"] = [];
  for (const batch of table.batches) {
    for (let i = 0; i < batch.numRows && rows.length < maxRows; i++) {
      rows.push(columns.map((_, column) => cellToString(batch.getChildAt(column)?.get(i))));
    }
    if (rows.length >= maxRows) break;
  }
  return { columns, rows, rowCount: table.numRows };
}

async function queryTable(sql: string) {
  const conn = await (await getDb()).connect();
  try {
    return await conn.query(sql);
  } finally {
    await conn.close();
  }
}

export async function runQuery(sql: string, maxRows = 500): Promise<QueryResult> {
  return preview(await queryTable(sql), maxRows);
}

// Only Explore needs to retain the full Arrow result for export.
// Replaying even successful SQL can change state or return different rows.
export async function runExportableQuery(sql: string, maxRows = 500) {
  const table = await queryTable(sql);
  return { ...preview(table, maxRows), toCsv: () => csvBlob(table) };
}

// A remounted query builder may start before an old connection closes.
let nextRowFile = 0;

/**
 * Run SQL over an in-memory rowset (e.g. rows returned by the Data API).
 * The rows are registered as a `result` view for the duration of the call, so
 * statements read naturally: `SELECT pos_team, avg(epa) FROM result GROUP BY 1`.
 */
export async function queryOverRows(
  rows: Record<string, unknown>[],
  sql: string,
  maxRows = 2000
): Promise<QueryResult> {
  const db = await getDb();
  const name = `__api_result_${++nextRowFile}.json`;
  await db.registerFileText(name, JSON.stringify(rows));
  const conn = await db.connect();
  try {
    await conn.query(
      `CREATE TEMP VIEW result AS SELECT * FROM read_json_auto('${name}')`
    );
    return preview(await conn.query(sql), maxRows);
  } finally {
    await conn.close();
    await db.dropFile(name).catch(() => undefined);
  }
}

/** Escape one CSV cell per RFC 4180. */
function csvCell(value: string | null): string {
  if (value == null) return "";
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** Encode the full result on demand. Both Arrow batches and CSV occupy memory. */
function csvBlob(table: ResultTable): Blob {
  const columns = table.schema.fields.map(field => field.name);
  const parts: string[] = [columns.map(csvCell).join(",") + "\n"];
  for (const batch of table.batches) {
    const lines: string[] = [];
    for (let i = 0; i < batch.numRows; i++) {
      const row: string[] = [];
      for (let c = 0; c < columns.length; c++) {
        row.push(csvCell(cellToString(batch.getChildAt(c)?.get(i))));
      }
      lines.push(row.join(","));
    }
    if (lines.length) parts.push(lines.join("\n") + "\n");
  }
  return new Blob(parts, { type: "text/csv" });
}
