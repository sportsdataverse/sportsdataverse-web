import { z } from "zod";
import { assets, previewSql } from "./publicSql.ts";
import type { Row } from "./workspaceQuery.ts";

const cell = z.strictObject({
  markdown: z.string().max(2000),
  sql: z.string().max(2000),
  minimum: z.number().int().min(-100000).max(100000),
  file: z.string().refine((f) => assets.some((a) => a.file === f)),
});
export const notebook = z.strictObject({
  version: z.literal(1),
  cells: z.array(cell).min(1).max(8),
});
export type Cell = z.infer<typeof cell>;
export const initial: Cell = {
  file: assets[0].file,
  markdown: "# Team rebounds\n- Select a season and a minimum total.",
  minimum: 100,
  sql: "SELECT team_abbreviation AS team, sum(value) AS rebounds FROM stats WHERE stat_name = 'totalRebounds' GROUP BY team HAVING sum(value) >= :minimum ORDER BY rebounds DESC, team",
};
export function compileCell(input: Cell) {
  const c = cell.parse(input);
  const sql = c.sql.replaceAll(":minimum", String(c.minimum));
  previewSql(sql);
  return sql;
}
export async function runCell(
  input: Cell,
  authorize: () => Promise<boolean>,
  execute: (sql: string, file: string) => Promise<Row[]>,
) {
  const sql = compileCell(input);
  if (!(await authorize())) throw Error("Access unavailable");
  const rows = await execute(sql, input.file);
  if (rows.length > 250) throw Error("Too many rows");
  const source = assets.find((a) => a.file === input.file)!;
  const bytes = new TextEncoder().encode(
    JSON.stringify({ file: source.file, sql, rows }),
  );
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hash = Array.from(new Uint8Array(digest), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
  return { rows, hash, file: source.file };
}
export function restoreBook(raw: string) {
  if (raw.length > 100000) throw Error("Notebook too large");
  const book = notebook.parse(JSON.parse(raw));
  book.cells.forEach(compileCell);
  return book.cells;
}
