import { recordDbTiming } from "./dbTiming.ts";
import { optionalRead } from "./optionalRead.ts";
import type { Db } from "mongodb";
import { PUBLIC_PACKAGE_FILTER, PUBLIC_PACKAGE_PROJECTION, type PublicPackage } from "./packageVisibility.ts";

type Connect = () => Promise<{ db: Db }>;

export function packageCount(connect: Connect, timeoutMs = 3000) {
  return packageRead("count", connect, timeoutMs, (db, maxTimeMS) =>
    db.collection("packages").countDocuments(PUBLIC_PACKAGE_FILTER, { maxTimeMS })
  );
}

type StoredPackage = Omit<PublicPackage, "_id" | "createdAt" | "updatedAt"> & {
  createdAt?: Date | string;
  updatedAt?: Date | string;
};

const asISO = (v: Date | string) => v instanceof Date ? v.toISOString() : v;

// The CMS still references the old repository-root logo. Respect any later edit.
const SDV_PY_RAW = "https://raw.githubusercontent.com/sportsdataverse/sportsdataverse-py";
export function publicLogo(url: string) {
  return url === `${SDV_PY_RAW}/main/sdv-py-logo.png` || url === `${SDV_PY_RAW}/master/sdv-py-logo.png`
    ? `${SDV_PY_RAW}/main/docs/static/img/sdv-py-logo.png`
    : url;
}

/** Preserve the API's publication ordering and the directory's alphabetical ordering. */
async function publicPackages(db: Db, order: "directory" | "api", maxTimeMS: number): Promise<PublicPackage[]> {
  const docs = await db
    .collection<StoredPackage>("packages")
    .find(PUBLIC_PACKAGE_FILTER, { projection: PUBLIC_PACKAGE_PROJECTION, maxTimeMS })
    .sort(order === "directory" ? { title: 1 } : { published: -1 })
    .toArray();
  return docs.map(({ _id, createdAt, updatedAt, ...fields }) => ({
    ...fields,
    ...(fields.logoHref ? { logoHref: publicLogo(fields.logoHref) } : {}),
    _id: String(_id),
    ...(createdAt === undefined ? {} : { createdAt: asISO(createdAt) }),
    ...(updatedAt === undefined ? {} : { updatedAt: asISO(updatedAt) }),
  }));
}

export function loadPackages(connect: Connect, order: "directory" | "api", timeoutMs = 8000) {
  return packageRead(order, connect, timeoutMs, (db, maxTimeMS) => publicPackages(db, order, maxTimeMS));
}

// Limit this request's wait without cancelling the shared Mongo connection.
// A slow connection may still serve the next request. Never start a late query.
async function packageRead<T>(
  operation: "api" | "directory" | "count",
  connect: Connect,
  timeoutMs: number,
  query: (db: Db, maxTimeMS: number) => Promise<T>
): Promise<T | null> {
  const start = performance.now();
  const deadline = start + timeoutMs;
  let connectedAt: number | undefined;
  return optionalRead("Public package read", timeoutMs, async (signal) => {
    const connection = await connect();
    signal.throwIfAborted();
    connectedAt = performance.now();
    // The caller's timer still bounds pool checkout and network waits. Passing
    // its AbortSignal to the driver could destroy a shared socket mid-read.
    // Give MongoDB the remaining execution budget (zero would mean unlimited).
    const remaining = Math.ceil(deadline - performance.now());
    if (remaining <= 0) throw new DOMException("Package read deadline elapsed", "TimeoutError");
    try {
      return await query(connection.db, remaining);
    } catch (error) {
      // MongoDB MaxTimeMSExpired may arrive just before the local timer.
      if (error instanceof Error && "code" in error && error.code === 50) {
        throw new DOMException("Mongo execution deadline elapsed", "TimeoutError");
      }
      throw error;
    }
  }, outcome => {
    const end = performance.now();
    recordDbTiming({
      operation: `packages.${operation}`, outcome, elapsedMs: end - start,
      connectMs: (connectedAt ?? end) - start, budgetMs: timeoutMs,
    });
  });
}
