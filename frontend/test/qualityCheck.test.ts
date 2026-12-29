import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { catalogSelection } from "../lib/catalogView.ts";
import { SITE } from "../lib/metadata.ts";
import { checked, qualityReports } from "../lib/publicQuality.ts";
import {
  checkRelease, fileDigest, fileIssue, fileLimitMiB, parseDigest, releaseLinks, releases,
} from "../lib/qualityCheck.ts";

test("verification links select the same approved file, report and season on every route", () => {
  assert.equal(releases.length, qualityReports.reduce((sum, report) => sum + report.rows.length, 0));
  for (const r of releases) {
    const report = qualityReports.find(item => item.dataset.slug === r.slug)!;
    assert.equal(r.status, report.rows.find(row => row.Season === r.year)?.Check);
    assert.equal(r.url, report.dataset.releases.find(file => file.year === r.year)?.url);
    const links = releaseLinks(r);
    const query = "?dataset=" + r.slug + "&season=" + r.year;
    assert.deepEqual(links, {
      path: "/data/quality" + query,
      quality: SITE + "/data/quality" + query,
      catalog: "/data/catalog" + query,
      coverage: "/data/availability" + query,
    });
    const params = Object.fromEntries(new URL(links.quality).searchParams);
    assert.deepEqual(catalogSelection(params), { slug: r.slug, year: String(r.year) });
    assert.equal(catalogSelection({ ...params, season: [params.season, params.season] }), null);
  }
});

test("only a full hexadecimal SHA-256 can produce a receipt", () => {
  const target = releases[0];
  for (const bad of ["", "a".repeat(63), "f".repeat(65), "g".repeat(64), target.sha256 + " file.csv"]) {
    assert.equal(parseDigest(bad), null);
    assert.equal(checkRelease(target, "paste", bad), null);
  }
  assert.equal(checkRelease({ ...target, sha256: "" }, "file", target.sha256), null);
  const result = checkRelease(target, "paste", " " + target.sha256.toUpperCase() + "\n")!;
  assert.equal(result.other, null);
  const { comparedAt, ...details } = result.receipt;
  assert.equal(new Date(comparedAt).toISOString(), comparedAt);
  assert.deepEqual(details, {
    version: 1, result: "match", method: "paste", dataset: target.slug, season: target.year,
    snapshotCheckedAt: checked, publishedAt: target.updated, source: target.url,
    expectedSha256: target.sha256, observedSha256: target.sha256,
  });
});

test("a different approved digest keeps the requested release in the mismatch receipt", () => {
  const [target, other] = releases;
  const result = checkRelease(target, "paste", other.sha256)!;
  assert.equal(result.other, other);
  assert.equal(result.receipt.result, "mismatch");
  assert.equal(result.receipt.source, target.url);
  assert.equal(result.receipt.observedSha256, other.sha256);
  assert.equal(result.receipt.expectedSha256, target.sha256);
});

test("local checks preserve BOM and CRLF bytes without disclosing the local name or contents", async () => {
  const bytes = Buffer.from("\uFEFFid,name\r\n1,example\r\n");
  const file = new File([bytes], "personal.csv");
  const digest = await fileDigest(file, new AbortController().signal);
  assert.equal(digest, createHash("sha256").update(bytes).digest("hex"));
  const result = checkRelease(releases[0], "file", digest)!;
  assert.equal(result.other, null);
  assert.equal(result.receipt.method, "file");
  assert.equal(result.receipt.result, "mismatch");
  assert.doesNotMatch(JSON.stringify(result.receipt), /personal|example/);
  assert.equal(checkRelease({ ...releases[0], sha256: digest }, "file", digest)?.receipt.result, "match");
});

test("empty and oversized files are rejected before reading", async () => {
  class Oversized extends Blob {
    get size() { return fileLimitMiB * 1024 * 1024 + 1; }
    async arrayBuffer(): Promise<ArrayBuffer> { throw new Error("Unexpected read"); }
  }
  assert.match(fileIssue(new Blob())!, /nonempty/);
  await assert.rejects(fileDigest(new Oversized(), new AbortController().signal), /exceeds/);
});

test("cancelling during read discards the result before hashing", async () => {
  const controller = new AbortController();
  class Cancelled extends Blob {
    async arrayBuffer() {
      controller.abort();
      return super.arrayBuffer();
    }
  }
  await assert.rejects(fileDigest(new Cancelled(["CSV"]), controller.signal), { name: "AbortError" });
  await assert.rejects(fileDigest(new Blob(["CSV"]), controller.signal), { name: "AbortError" });
});
