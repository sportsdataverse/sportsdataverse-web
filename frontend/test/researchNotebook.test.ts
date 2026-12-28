import test from "node:test";
import assert from "node:assert/strict";
import {
  initial,
  restoreBook,
  runCell,
  compileCell,
} from "../lib/researchNotebook.ts";
test("saved inputs reproduce outputs and every execution checks access", async () => {
  const [cell] = restoreBook(JSON.stringify({ version: 1, cells: [initial] }));
  let calls = 0;
  const run = (ok: boolean) =>
    runCell(
      cell,
      async () => {
        calls++;
        return ok;
      },
      async (sql) => {
        assert.match(sql, />= 100/);
        return [{ team: "A", rebounds: 115 }];
      },
    );
  assert.deepEqual(await run(true), await run(true));
  await assert.rejects(run(false));
  assert.equal(calls, 3);
});
test("shared definitions cannot load uploads, external sources or extra cells", () => {
  for (const x of [
    { file: "upload.csv" },
    { sql: "DELETE FROM stats" },
    { minimum: "1; SELECT 2" },
    { result: [{ id: "private" }] },
  ]) {
    assert.throws(() =>
      restoreBook(
        JSON.stringify({ version: 1, cells: [{ ...initial, ...x }] }),
      ),
    );
  }
  assert.throws(() =>
    compileCell({
      ...initial,
      sql: "SELECT * FROM stats JOIN read_csv('local.csv') ON true",
    }),
  );
});
