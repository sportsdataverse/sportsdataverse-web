import { catalogRead, type Connect } from "./catalogRead.ts";
import type { ProjectType } from "./types.ts";

// Public responses omit CMS identities, ownership keys and any future
// database-only fields. Older records predate the visibility toggle.
export const projectProjection = {
  _id: 1, id: 1, name: 1, description: 1, githubURL: 1, coverImage: 1,
  previewURL: 1, tools: 1, pinned: 1, createdAt: 1, updatedAt: 1,
} as const satisfies Partial<Record<keyof ProjectType, 1>>;
type Listing = Pick<ProjectType, keyof typeof projectProjection>;

const list = catalogRead<Listing[]>("projects.list", async (db, maxTimeMS) => {
  const docs = await db.collection<Omit<Listing, "_id">>("projects")
    .find({ pinned: { $ne: false } }, { projection: projectProjection, maxTimeMS })
    .sort({ createdAt: -1, _id: -1 })
    .toArray();
  // Convert BSON ids and legacy dates to their wire values for both readers.
  return JSON.parse(JSON.stringify(docs));
});

export function loadPublicProjects(connect: Connect, timeoutMs = 8000) {
  return list(connect, timeoutMs);
}
