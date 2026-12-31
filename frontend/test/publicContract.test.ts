import assert from "node:assert/strict";
import test from "node:test";
import { contractLink, editions, inspectRead, reads, selectContract } from "../lib/publicContract.ts";

test("all operation links round trip without embedding example inputs", () => {
  assert.equal(new Set(reads.map(read => read.id)).size, 6);
  for (const snapshot of editions) for (const read of reads) {
    const url = new URL(contractLink(snapshot.revision, read.id), "https://example.org");
    assert.equal(url.hash, "#contract");
    assert.deepEqual([...url.searchParams.keys()], ["edition", "operation"]);
    assert.deepEqual(selectContract(Object.fromEntries(url.searchParams)), { snapshot, read });
  }
  assert.equal(selectContract({ edition: "future" }), null);
  assert.equal(selectContract({ operation: ["wnba-plays", "mbb-export"] }), null);
  assert.equal(selectContract({ edition: "current" })?.read.path, "/v1/mbb/schedule");
});

test("a parameter is specific to both the snapshot and the operation", () => {
  const { read } = selectContract({ operation: "wnba-plays" })!;
  const latest = inspectRead(read, "a840507", "2025", "", " ft_trip_id ");
  const old = inspectRead(read, "c190887", "2025", "", "ft_trip_id");
  assert.equal(latest.known, true);
  assert.equal(old.known, false);
  assert.deepEqual(latest.parameters.filter(name => !old.parameters.includes(name)), ["ft_trip_id"]);
  assert.equal(inspectRead(reads[0], "a840507", "", "", "ft_trip_id").known, false);
  assert.equal(inspectRead(reads[0], "a840507", "", "", "__proto__").known, false);
  assert.equal(latest.example, "/v1/wnba_stats/pbp?season=2025&limit=3");
});

test("exports require an integer season, fixed path and an allowed format", () => {
  const { read } = selectContract({ operation: "mbb-export" })!;
  for (const season of ["", "20.5", "2025&format=csv", "2025 "]) {
    assert.equal(inspectRead(read, "a840507", season, "csv", "").example, null);
  }
  assert.equal(inspectRead(read, "c190887", "2024", "json", "").example, null);
  for (const format of ["csv", "parquet"]) {
    assert.equal(inspectRead(read, "a840507", "2025", format, "authorization").example,
      "/v1/export/mbb/schedule?season=2025&format=" + format);
  }
  assert.equal(inspectRead(reads[0], "c190887", "", "csv", "").example, "/v1/mbb/schedule?limit=3");
});
