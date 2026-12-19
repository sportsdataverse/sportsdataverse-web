import { optionalRead } from "./optionalRead.ts";
import type { Db } from "mongodb";
import type { PackageDoc } from "./packageSchema.ts";
import { PUBLIC_PACKAGE_FILTER, PUBLIC_PACKAGE_PROJECTION } from "./packageVisibility.ts";

type Connect = () => Promise<{ db: Db }>;

export function packageCount(connect: Connect, timeoutMs = 3000) {
  return packageRead(connect, timeoutMs, (db, signal) =>
    db.collection("packages").countDocuments(PUBLIC_PACKAGE_FILTER, { signal })
  );
}

export function loadDirectory(connect: Connect, timeoutMs = 8000) {
  return packageRead(connect, timeoutMs, async (db, signal) => {
    const docs = await db
      .collection<Omit<PackageDoc, "_id">>("packages")
      .find(PUBLIC_PACKAGE_FILTER, { projection: PUBLIC_PACKAGE_PROJECTION, signal })
      .sort({ title: 1 })
      .toArray();
    // Preserve legacy BSON date and ObjectId serialization for the client.
    return JSON.parse(JSON.stringify(docs)) as PackageDoc[];
  });
}

// Limit this request's wait without cancelling the shared Mongo connection.
// A slow connection may still serve the next request. Never start a late query.
async function packageRead<T>(
  connect: Connect,
  timeoutMs: number,
  query: (db: Db, signal: AbortSignal) => Promise<T>
): Promise<T | null> {
  return optionalRead("Public package read", timeoutMs, async (signal) => {
    const connection = await connect();
    signal.throwIfAborted();
    return query(connection.db, signal);
  });
}
