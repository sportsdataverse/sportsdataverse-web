import { optionalRead, timedRead } from "./optionalRead.ts";
import type { Db } from "mongodb";
import { PUBLIC_PACKAGE_FILTER, PUBLIC_PACKAGE_PROJECTION, type PublicPackage } from "./packageVisibility.ts";

type Connect = () => Promise<{ db: Db }>;

export function packageCount(connect: Connect, timeoutMs = 3000) {
  return packageRead(connect, timeoutMs, (db, signal) =>
    db.collection("packages").countDocuments(PUBLIC_PACKAGE_FILTER, { signal })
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
async function publicPackages(db: Db, order: "directory" | "api", signal: AbortSignal): Promise<PublicPackage[]> {
  const docs = await db
    .collection<StoredPackage>("packages")
    .find(PUBLIC_PACKAGE_FILTER, { projection: PUBLIC_PACKAGE_PROJECTION, signal })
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
  return packageRead(connect, timeoutMs, (db, signal) => publicPackages(db, order, signal));
}

// Limit this request's wait without cancelling the shared Mongo connection.
// A slow connection may still serve the next request. Never start a late query.
async function packageRead<T>(
  connect: Connect,
  timeoutMs: number,
  query: (db: Db, signal: AbortSignal) => Promise<T>
): Promise<T | null> {
  return optionalRead("Public package read", timeoutMs, async (signal) => {
    const connection = await timedRead("Mongo connect", connect);
    signal.throwIfAborted();
    return timedRead("Mongo packages", () => query(connection.db, signal));
  });
}
