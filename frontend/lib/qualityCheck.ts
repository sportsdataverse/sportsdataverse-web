import { SITE } from "./metadata.ts";
import { checked, qualityReports } from "./publicQuality.ts";

export const fileLimitMiB = 32;
export const releases = qualityReports.flatMap(({ dataset, rows }) =>
  dataset.releases.map(release => ({
    slug: dataset.slug, name: dataset.league + " · " + dataset.title, year: release.year,
    file: release.file, url: release.url, sha256: release.sha256, updated: release.updated,
    rows: release.rowCount, status: rows.find(row => row.Season === release.year)?.Check ?? "Missing",
  })));

export type PublicRelease = (typeof releases)[number];
export type CheckMethod = "file" | "paste";

export function releaseLinks({ slug, year }: PublicRelease) {
  const params = new URLSearchParams({ dataset: slug, season: String(year) });
  const path = "/data/quality?" + params;
  return {
    path, quality: SITE + path,
    catalog: "/data/catalog?" + params,
    coverage: "/data/availability?" + params,
  };
}

export function parseDigest(value: string) {
  const digest = value.trim();
  return /^[0-9a-f]{64}$/i.test(digest) ? digest.toLowerCase() : null;
}

export function fileIssue(file: Blob) {
  if (file.size < 1) return "Choose a nonempty file.";
  if (file.size > fileLimitMiB * 1024 * 1024) {
    return "File exceeds " + fileLimitMiB + " MiB. Paste a checksum instead.";
  }
  if (!globalThis.crypto?.subtle) return "Local hashing is unavailable. Paste a checksum instead.";
  return null;
}

// Read the original bytes, including any BOM and CRLF. A text decode can change the digest.
export async function fileDigest(file: Blob, signal: AbortSignal) {
  const issue = fileIssue(file);
  if (issue) throw new Error(issue);
  signal.throwIfAborted();
  const bytes = await file.arrayBuffer();
  signal.throwIfAborted();
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  signal.throwIfAborted();
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

// Explicit public metadata only. The browser's file object never enters the receipt.
export function checkRelease(target: PublicRelease, method: CheckMethod, input: string) {
  const observed = parseDigest(input);
  const expected = parseDigest(target.sha256);
  if (!observed || !expected) return null;
  const match = observed === expected;
  return {
    other: match ? null : releases.find(r => parseDigest(r.sha256) === observed) ?? null,
    receipt: {
      version: 1, method, result: match ? "match" : "mismatch", comparedAt: new Date().toISOString(),
      snapshotCheckedAt: checked, dataset: target.slug, season: target.year, source: target.url,
      publishedAt: target.updated, expectedSha256: expected, observedSha256: observed,
    },
  };
}
