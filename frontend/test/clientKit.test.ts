import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { initialQuery } from "../lib/workspaceQuery.ts";
import { diagnostic } from "../lib/requestInspector.ts";
import {
  contract,
  supportCase,
  excelQuery,
  excelSource,
} from "../lib/clientKit.ts";

const q = {
  ...initialQuery("nba", "private_table"),
  column: "private_column",
  value: "private_value",
};
test("support file contains a mock with no raw server or filter text", () => {
  const d = diagnostic(
    q,
    { headers: new Headers({ Authorization: "private_header" }), status: 429 },
    { data: [{ key: { private_data: "private_token" } }], url: "/private_url" },
    14,
  );
  const json = supportCase(d, crypto.randomUUID());
  assert(!json.includes("private"));
  assert.equal(JSON.parse(json).response.status, 429);
  assert.equal(JSON.parse(json).fixture.body.table, "schedule");
});
test("generated contract runs and pinpoints bad keys and nulls", () => {
  const dir = mkdtempSync(join(tmpdir(), "sdv-kit-"));
  try {
    const path = join(dir, "check.mjs");
    const script = contract(q, "id,score", "score", "id");
    assert(!script.includes("private"));
    writeFileSync(path, script);
    assert.equal(spawnSync(process.execPath, [path]).status, 0);
    const check = (data: unknown[]) => {
      const file = join(dir, "input.json");
      writeFileSync(file, JSON.stringify({ data }));
      return spawnSync(process.execPath, [path, file], { encoding: "utf8" });
    };
    const row = { id: 1, score: null };
    assert.equal(check([row]).status, 0);
    assert.match(check([row, row]).stderr, /Duplicate id/);
    assert.match(check([{ id: 1 }]).stderr, /Missing score/);
    assert.match(
      check([{ id: null, score: 1 }]).stderr,
      /Unexpected null for id/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test("keys must be non-null and declared, column names are bounded", () => {
  for (const c of ["id,id", "x-y", "score", "id,script()"])
    assert.throws(() => contract(q, c, "", "id"));
  assert.throws(() => contract(q, "id", "id", "id"));
});
test("Excel reads local CSV and credentials remain in a separate process", () => {
  assert.doesNotMatch(excelQuery, /Bearer|SDV_API_KEY|Web.Contents/);
  assert.match(excelQuery, /Binary\.Buffer\(File\.Contents\(ScoresPath\)\)/);
  assert.match(excelSource, /os.environ\["SDV_API_KEY"\]/);
  assert.match(excelSource, /HTTPSConnection\("data.sportsdataverse.org"/);
});
