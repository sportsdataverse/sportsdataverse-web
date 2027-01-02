import { rename, unlink, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { packageSnapshot } from "../lib/packageSnapshot.ts";

const source = "https://www.sportsdataverse.org/api/packages";
const output = fileURLToPath(new URL("../content/packageSnapshot.json", import.meta.url));
const maxBytes = 2 * 1024 * 1024;

export async function refreshPackageSnapshot(target, request = fetch) {
  const response = await request(source, {
    signal: AbortSignal.timeout(8000), redirect: "error", credentials: "omit", cache: "no-store",
  });
  const at = Date.parse(response.headers.get("date") ?? "");
  const age = response.headers.get("age");
  if (response.status !== 200 || !response.body || response.headers.has("content-range") || !Number.isFinite(at) ||
      response.headers.get("content-type")?.split(";")[0].trim() !== "application/json" ||
      (age !== null && !/^0+$/.test(age)) || Date.now() - at > 60_000 || at > Date.now()) {
    // Access denials and stale headers can arrive before an arbitrarily large body.
    // Release the connection without buffering it or disturbing the last good count.
    await response.body?.cancel().catch(() => {});
    throw new Error("Unavailable public directory");
  }

  // Bound the decoded response even when a proxy omits Content-Length.
  const chunks = [];
  let size = 0;
  for await (const part of response.body) {
    size += part.byteLength;
    if (size > maxBytes) throw new Error("Directory too large");
    chunks.push(part);
  }
  const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  // Any change to the two-field, unpaginated envelope needs review before counting.
  if (data?.success !== true || Object.keys(data).length !== 2 || !Array.isArray(data.message)) {
    throw new Error("Invalid directory");
  }
  const ids = new Set();
  for (const row of data.message) {
    // Do not filter on published. Legacy public listings may carry false.
    if (typeof row?._id !== "string" || !row._id.trim() || ids.has(row._id) ||
        typeof row.title !== "string" || !row.title.trim() || "submittedBy" in row) {
      throw new Error("Invalid public listing");
    }
    ids.add(row._id);
  }
  const snapshot = packageSnapshot({ count: ids.size, asOf: new Date(at).toISOString() });
  if (!snapshot || Date.now() - at > 60_000) throw new Error("Stale directory");
  const temp = target + "." + process.pid + ".tmp";
  try {
    await writeFile(temp, JSON.stringify(snapshot, null, 2) + "\n");
    await rename(temp, target);
  } finally {
    await unlink(temp).catch(() => {});
  }
  return snapshot;
}

export function productionBuild(env) {
  return env.VERCEL === "1" && env.VERCEL_ENV === "production";
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const build = process.argv.includes("--build");
  if (!build || productionBuild(process.env)) {
    try {
      const snapshot = await refreshPackageSnapshot(output);
      console.log("Package snapshot", snapshot.count, snapshot.asOf);
    } catch {
      console.warn("Could not refresh the public package count. Keeping the previous snapshot.");
      if (!build) process.exitCode = 1;
    }
  }
}
