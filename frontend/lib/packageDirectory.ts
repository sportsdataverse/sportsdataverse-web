import { catalogRead, type Connect } from "./catalogRead.ts";
import type { Db } from "mongodb";
import { PUBLIC_PACKAGE_FILTER, PUBLIC_PACKAGE_PROJECTION, type PublicPackage } from "./packageVisibility.ts";

const count = catalogRead("packages.count", (db, maxTimeMS) =>
  db.collection("packages").countDocuments(PUBLIC_PACKAGE_FILTER, { maxTimeMS })
);

export function packageCount(connect: Connect, timeoutMs = 3000) {
  return count(connect, timeoutMs);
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

const lists = {
  api: catalogRead("packages.api", (db, ms) => publicPackages(db, "api", ms)),
  directory: catalogRead("packages.directory", (db, ms) => publicPackages(db, "directory", ms)),
};

export function loadPackages(connect: Connect, order: "directory" | "api", timeoutMs = 8000) {
  return lists[order](connect, timeoutMs);
}
