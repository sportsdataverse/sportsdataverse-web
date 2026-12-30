import type { PublicRelease } from "./publicQuality.ts";
import { fileLimitMiB, sidecarLimitKiB, type CheckMethod } from "./qualityView.ts";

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

// Reject embedded line breaks and binary data before trimming any whitespace.
// Never persist an input filename in a receipt, an error, or the current URL.
export function checkRelease(releases: PublicRelease[], target: PublicRelease, method: CheckMethod, input: string) {
  const entry = input.replace(/\r?\n$/, "");
  if (/\p{Cc}|\p{Zl}|\p{Zp}/u.test(entry)) return null;
  const line = method !== "file" && /^([0-9a-f]{64}) [ *](.+)$/i.exec(entry.trim());
  const observed = parseDigest(line ? line[1] : entry);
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

export type Check = NonNullable<ReturnType<typeof checkRelease>>;

export async function verifyInput(releases: PublicRelease[], target: PublicRelease, method: CheckMethod,
  input: Blob | string, signal: AbortSignal): Promise<Check | string> {
  signal.throwIfAborted();
  let value: string;
  if (typeof input === "string") {
    if (method !== "paste") return "Choose a file first.";
    value = input;
  } else if (method === "file") {
    const issue = fileIssue(input);
    if (issue) return issue;
    value = await fileDigest(input, signal);
  } else {
    if (method !== "sidecar" || !input.size || input.size > sidecarLimitKiB * 1024) {
      return "Choose a nonempty checksum file up to " + sidecarLimitKiB + " KiB.";
    }
    const bytes = await input.arrayBuffer();
    signal.throwIfAborted();
    try {
      value = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      return "Choose a UTF-8 checksum file with one entry.";
    }
  }
  signal.throwIfAborted();
  return checkRelease(releases, target, method, value)
    ?? "Enter all 64 hexadecimal characters or one sha256sum line.";
}
