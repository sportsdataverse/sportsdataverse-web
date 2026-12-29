import type { PublicRelease } from "./publicQuality.ts";
import { fileLimitMiB, type CheckMethod } from "./qualityView.ts";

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

// A single sha256sum text or binary line is valid only in paste mode. Do not
// persist its optional filename in a receipt, an error, or the current URL.
export function checkRelease(releases: PublicRelease[], target: PublicRelease, method: CheckMethod, input: string) {
  const line = method === "paste" && /^([0-9a-f]{64}) [ *](.+)$/i.exec(input.trim());
  const observed = parseDigest(line ? line[1] : input);
  const expected = parseDigest(target.sha256);
  if (!observed || !expected) return null;
  const match = observed === expected;
  return {
    differentFilename: !!line && line[2] !== target.file,
    other: match ? null : releases.find(r => parseDigest(r.sha256) === observed) ?? null,
    receipt: {
      version: 1, method, result: match ? "match" : "mismatch", comparedAt: new Date().toISOString(),
      snapshotCheckedAt: target.checked, dataset: target.slug, season: target.year, source: target.url,
      publishedAt: target.updated, expectedSha256: expected, observedSha256: observed,
    },
  };
}
