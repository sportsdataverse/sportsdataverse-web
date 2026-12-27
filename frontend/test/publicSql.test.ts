import test from "node:test";
import assert from "node:assert/strict";
import { assets, example, previewSql } from "../lib/publicSql.ts";
import { publicRelease } from "../lib/publicRelease.ts";

test("only bounded SELECT queries over stats", () => {
  assert.match(previewSql(example), /LIMIT 250$/);
  assert.ok(previewSql("select count(*) from stats;"));
  for (const query of ["select * from stats; copy stats to 'x'", "select * from stats, read_csv('x')",
    "select * from stats --", "select * from 'https://other.example'", "delete from stats",
    "select * from stats join 'users.parquet' using (team_id)"]) {
    assert.throws(() => previewSql(query));
  }
});

test("allowlist denies custom URLs and refuses partial or changed release bytes", async () => {
  let requests = 0;
  const mock: typeof fetch = async url => {
    requests++;
    assert.equal(url, assets[0].url);
    return new Response("partial");
  };
  assert.equal((await publicRelease("https://other.example", mock)).status, 404);
  assert.equal((await publicRelease(assets[0].file, mock)).status, 502);
  assert.equal(requests, 1);
});
