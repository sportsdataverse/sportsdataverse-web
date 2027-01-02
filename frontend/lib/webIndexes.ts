import { isDeepStrictEqual } from "node:util";
import type { Db } from "mongodb";

export type WebIndex = {
  collection: string;
  key: Record<string, 1 | -1>;
  options?: {
    unique?: boolean;
    sparse?: boolean;
    expireAfterSeconds?: number;
    partialFilterExpression?: Record<string, unknown>;
  };
};
const expiry = { key: { expiresAt: 1 }, options: { expireAfterSeconds: 0 } } as const;
const identity = { unique: true, sparse: true };

export const webIndexes = {
  email: { collection: "people", key: { email: 1 }, options: identity },
  login: { collection: "people", key: { githubLogin: 1 }, options: identity },
  status: { collection: "people", key: { status: 1, createdAt: -1 } },
  packages: {
    collection: "packages", key: { submittedBy: 1, title: 1 },
    options: { unique: true, partialFilterExpression: { submittedBy: { $exists: true } } },
  },
  responses: { collection: "responses", key: { personId: 1, createdAt: -1 } },
  rate: { collection: "rate_limits", ...expiry },
  activity: { collection: "workspace_activation", ...expiry },
  slots: { collection: "workspace_live_slots", ...expiry },
} satisfies Record<string, WebIndex>;

// Staged restricted accounts can inspect these indexes but cannot create or repair them.
// Missing metadata, incompatible definitions and authorization errors all stop the caller.
export async function ensureWebIndex(db: Db, name: keyof typeof webIndexes): Promise<string> {
  return ensureIndexSpec(db, webIndexes[name]);
}

export async function ensureIndexSpec(db: Db, { collection, key, options }: WebIndex): Promise<string> {
  const target = db.collection(collection);
  const mode = process.env.MONGODB_INDEX_MODE;
  if (mode === undefined) return options ? target.createIndex(key, options) : target.createIndex(key);
  if (mode !== "verify") throw new Error("Invalid MongoDB index mode");
  const indexes = await target.listIndexes({ maxTimeMS: 5000 }).toArray();
  const match = indexes.find(i =>
    isDeepStrictEqual(Object.entries(i.key), Object.entries(key)) &&
    (i.unique ?? false) === (options?.unique ?? false) &&
    (i.sparse ?? false) === (options?.sparse ?? false) &&
    i.expireAfterSeconds === options?.expireAfterSeconds &&
    isDeepStrictEqual(i.partialFilterExpression, options?.partialFilterExpression) &&
    !i.hidden && !i.collation && !i.prepareUnique && !i.buildUUID);
  if (!match?.name) throw new Error("Required index unavailable: " + collection);
  return match.name;
}
