import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { catalogSelection } from "../lib/catalogView.ts";
import { SITE } from "../lib/metadata.ts";
import { checked, qualityReports, releases } from "../lib/publicQuality.ts";
import { checkRelease, fileDigest, fileIssue, parseDigest, verifyInput } from "../lib/qualityCheck.ts";
import { checksumLine, fileLimitMiB, releaseLinks, sidecarLimitKiB } from "../lib/qualityView.ts";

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
    assert.equal(checkRelease(releases, target, "paste", bad), null);
  }
  assert.equal(checkRelease(releases, { ...target, sha256: "" }, "file", target.sha256), null);
  const result = checkRelease(releases, target, "paste", " " + target.sha256.toUpperCase() + "\n")!;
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
  const result = checkRelease(releases, target, "paste", other.sha256)!;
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
  const result = checkRelease(releases, releases[0], "file", digest)!;
  assert.equal(result.other, null);
  assert.equal(result.receipt.method, "file");
  assert.equal(result.receipt.result, "mismatch");
  assert.doesNotMatch(JSON.stringify(result.receipt), /personal|example/);
  assert.equal(checkRelease(releases, { ...releases[0], sha256: digest }, "file", digest)?.receipt.result, "match");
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

test("verifier metadata is restricted to public release identifiers and summary values", () => {
  for (const target of releases) {
    assert.deepEqual(Object.keys(target).sort(),
      ["checked", "file", "name", "rows", "sha256", "slug", "status", "updated", "url", "year"]);
    assert.equal(target.checked, checked);
    assert.match(target.file, /^[a-zA-Z0-9_-]+\.csv$/);
  }
});

test("downloaded checksum lines round-trip as text and binary for every public file", () => {
  for (const target of releases) {
    const line = checksumLine(target);
    assert.equal(line, target.sha256 + "  " + target.file + "\n");
    for (const entry of [line, line.replace("  ", " *").replace("\n", "\r\n")]) {
      const result = checkRelease(releases, target, "paste", entry)!;
      assert.equal(result.receipt.result, "match");
      assert.equal(result.receipt.observedSha256, target.sha256);
      assert.equal(result.differentFilename, false);
      assert.equal(checkRelease(releases, target, "file", entry), null);
    }
  }
});

test("a pasted filename can warn but never selects the release or enters the result", () => {
  const [target, other] = releases;
  for (const digest of [target.sha256, other.sha256]) {
    const result = checkRelease(releases, target, "paste", digest + " *private file.csv")!;
    assert.equal(result.differentFilename, true);
    assert.equal(result.receipt.result, digest === target.sha256 ? "match" : "mismatch");
    assert.equal(result.receipt.season, target.year);
    assert.doesNotMatch(JSON.stringify(result), /private/);
  }
});

test("malformed or multiple checksum entries never produce a receipt", () => {
  const target = releases[0];
  const hash = target.sha256;
  for (const bad of [hash + " *", hash + ":file", hash + "\n  filename", hash + "\n" + hash,
    checksumLine(target) + checksumLine(target), hash + "  file.csv\rmore", hash.slice(1) + " *file"]) {
    assert.equal(checkRelease(releases, target, "paste", bad), null);
  }
});

test("local checksum files preserve method and release without claiming to verify CSV bytes", async () => {
  for (const target of releases) {
    for (const text of [target.sha256, checksumLine(target), "\uFEFF" + target.sha256 + " *" + target.file + "\r\n"]) {
      const source = new File([text], "personal.sha256");
      const result = await verifyInput(releases, target, "sidecar", source, new AbortController().signal);
      assert.ok(typeof result !== "string");
      assert.equal(result.receipt.method, "sidecar");
      assert.equal(result.receipt.result, "match");
      assert.equal(result.receipt.source, target.url);
      assert.equal(result.differentFilename, false);
      assert.doesNotMatch(JSON.stringify(result), /personal/);
    }
  }
});

test("a known checksum for another season preserves the selected CSV for recovery", async () => {
  const [target, other] = releases;
  const source = new Blob([other.sha256 + " *private file.csv\n"]);
  const result = await verifyInput(releases, target, "sidecar", source, new AbortController().signal);
  assert.ok(typeof result !== "string");
  assert.equal(result.other, other);
  assert.equal(result.differentFilename, true);
  assert.equal(result.receipt.source, target.url);
  assert.equal(result.receipt.result, "mismatch");
  assert.doesNotMatch(JSON.stringify(result), /private/);
});

test("checksum import rejects multiple lines, invalid UTF-8 and control bytes", async () => {
  const target = releases[0];
  const line = checksumLine(target);
  for (const source of [new Blob([line, line]), new Blob([line, "\n"]), new Blob([target.sha256 + " *x\0.csv"]),
    new Blob([target.sha256 + " *x", new Uint8Array([0xff]), ".csv"]), new Blob(["\n", line])]) {
    const result = await verifyInput(releases, target, "sidecar", source, new AbortController().signal);
    assert.equal(typeof result, "string");
  }
});

test("checksum files are bounded before reading and cancelled reads cannot create a receipt", async () => {
  const controller = new AbortController();
  const verify = (file: Blob) => verifyInput(releases, releases[0], "sidecar", file, controller.signal);
  class Unreadable extends Blob {
    async arrayBuffer(): Promise<ArrayBuffer> { throw new Error("Unexpected read"); }
  }
  const limit = sidecarLimitKiB * 1024;
  for (const file of [new Unreadable(), new Unreadable(["x".repeat(limit + 1)])]) {
    assert.match(String(await verify(file)), /nonempty checksum file/);
  }
  const atLimit = new Blob([releases[0].sha256.padEnd(limit)]);
  assert.equal(typeof await verify(atLimit), "object");
  class Cancelled extends Blob {
    async arrayBuffer() { controller.abort(); return super.arrayBuffer(); }
  }
  await assert.rejects(verify(new Cancelled([checksumLine(releases[0])])), { name: "AbortError" });
  await assert.rejects(verify(atLimit), { name: "AbortError" });
});
